import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _ClinicMembership {
  const _ClinicMembership({required this.role, this.clinicName});

  final String role;
  final String? clinicName;
}

class _HomePageState extends State<HomePage> {
  final _clinicNameController = TextEditingController();
  late Future<_ClinicMembership?> _membership;
  bool _creating = false;

  @override
  void initState() {
    super.initState();
    _membership = _loadMembership();
  }

  @override
  void dispose() {
    _clinicNameController.dispose();
    super.dispose();
  }

  Future<_ClinicMembership?> _loadMembership() async {
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null) return null;

    final data = await client
        .from('clinic_members')
        .select('role, clinics(name)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

    if (data == null) return null;
    final clinic = data['clinics'] as Map<String, dynamic>?;
    return _ClinicMembership(
      role: data['role'] as String,
      clinicName: clinic?['name'] as String?,
    );
  }

  Future<void> _createClinic() async {
    final name = _clinicNameController.text.trim();
    if (name.length < 2) return;

    setState(() => _creating = true);
    try {
      await Supabase.instance.client
          .rpc('create_clinic', params: {'p_name': name});
      if (!mounted) return;
      setState(() => _membership = _loadMembership());
    } on PostgrestException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  Future<void> _signOut() async {
    await Supabase.instance.client.auth.signOut();
    if (mounted) context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final email = Supabase.instance.client.auth.currentUser?.email ?? '';

    return Scaffold(
      appBar: AppBar(
        title: const Text('ClinicDesk'),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            onPressed: _signOut,
            icon: const Icon(Icons.logout_rounded),
          ),
        ],
      ),
      body: FutureBuilder<_ClinicMembership?>(
        future: _membership,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final membership = snapshot.data;
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  'Could not load your clinic.\n${snapshot.error}',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          if (membership == null) {
            return Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Icon(
                        Icons.local_hospital_outlined,
                        size: 56,
                        color: scheme.primary,
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'Create your clinic',
                        textAlign: TextAlign.center,
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Signed in as $email. This becomes your workspace.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: scheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 24),
                      TextField(
                        controller: _clinicNameController,
                        textInputAction: TextInputAction.done,
                        onSubmitted: (_) => _createClinic(),
                        decoration: const InputDecoration(
                          labelText: 'Clinic name',
                          hintText: 'Asha Family Clinic',
                        ),
                      ),
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: _creating ? null : _createClinic,
                        child: _creating
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child:
                                    CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Create clinic'),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }

          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                membership.role == 'owner'
                    ? 'Owner workspace'
                    : membership.role == 'doctor'
                        ? 'Doctor workspace'
                        : 'Reception workspace',
                style: TextStyle(
                  color: scheme.primary,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                membership.clinicName ?? 'Your clinic',
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Text(
                'Signed in as $email',
                style: TextStyle(color: scheme.onSurfaceVariant),
              ),
              const SizedBox(height: 20),
              ..._modules.map(
                (m) => Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    child: ListTile(
                      leading: Icon(m.icon, color: scheme.primary),
                      title: Text(m.name),
                      subtitle: Text(m.note),
                      trailing: Chip(
                        label: Text(m.status),
                        visualDensity: VisualDensity.compact,
                      ),
                      onTap: m.route == null ? null : () => context.push(m.route!),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Module {
  const _Module(this.name, this.note, this.status, this.icon, {this.route});

  final String name;
  final String note;
  final String status;
  final IconData icon;
  final String? route;
}

const _modules = [
  _Module('Patients', 'Registry, search, CSV import', 'Ready',
      Icons.people_alt_outlined,
      route: '/patients'),
  _Module('Appointments', 'Day queue, status, reminders', 'Ready',
      Icons.calendar_month_outlined,
      route: '/appointments'),
  _Module('Visits & Rx', 'Notes and prescription PDF', 'Web only',
      Icons.description_outlined),
  _Module('Billing', 'Invoices, payments, dues', 'Ready',
      Icons.receipt_long_outlined,
      route: '/billing'),
  _Module('Reports', 'Daily collections', 'Web only', Icons.bar_chart_outlined),
];
