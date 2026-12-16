import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../format.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _ClinicMembership {
  const _ClinicMembership({
    required this.role,
    this.clinicName,
    this.plan = 'trial',
    this.planStatus = 'trialing',
    this.trialEndsAt,
    this.paidUntil,
  });

  final String role;
  final String? clinicName;
  final String plan;
  final String planStatus;
  final DateTime? trialEndsAt;
  final DateTime? paidUntil;

  DateTime? get accessEndsAt => planStatus == 'trialing'
      ? trialEndsAt
      : planStatus == 'active'
          ? paidUntil
          : null;

  bool get hasAccess {
    if (planStatus != 'trialing' && planStatus != 'active') return false;
    final ends = accessEndsAt;
    return ends != null && ends.isAfter(DateTime.now());
  }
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
        .select(
            'role, clinics(name, plan, plan_status, trial_ends_at, paid_until)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

    if (data == null) return null;
    final clinic = data['clinics'] as Map<String, dynamic>?;
    return _ClinicMembership(
      role: data['role'] as String,
      clinicName: clinic?['name'] as String?,
      plan: clinic?['plan'] as String? ?? 'trial',
      planStatus: clinic?['plan_status'] as String? ?? 'trialing',
      trialEndsAt: DateTime.tryParse(clinic?['trial_ends_at'] as String? ?? ''),
      paidUntil: DateTime.tryParse(clinic?['paid_until'] as String? ?? ''),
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

          if (!membership.hasAccess) {
            return _LockedView(
              membership: membership,
              email: email,
              onSignOut: _signOut,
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

class _LockedView extends StatelessWidget {
  const _LockedView({
    required this.membership,
    required this.email,
    required this.onSignOut,
  });

  final _ClinicMembership membership;
  final String email;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final ends = membership.accessEndsAt;
    final endsLabel = ends == null ? null : fmtDateIst(ends, withYear: true);
    final title = membership.planStatus == 'trialing'
        ? 'Your free trial has ended'
        : 'Your plan has ended';

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Icon(Icons.lock_clock_outlined, size: 56, color: scheme.primary),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context)
                    .textTheme
                    .titleLarge
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              Text(
                '${membership.clinicName ?? 'Your clinic'} is paused'
                '${endsLabel != null ? ' since $endsLabel' : ''}. '
                'Your patients, appointments, visits and invoices are safe — nothing has been deleted.',
                textAlign: TextAlign.center,
                style: TextStyle(color: scheme.onSurfaceVariant),
              ),
              const SizedBox(height: 20),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Pay by bank transfer',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      const _BankRow('Account holder', 'Mr. Babu Rao Mahatpure'),
                      const _BankRow('Bank', 'IDFC First Bank'),
                      const _BankRow('Account number', '10071139253'),
                      const _BankRow('IFSC', 'IDFB0041381'),
                      const SizedBox(height: 8),
                      Text(
                        "Solo ₹599/month · Clinic ₹1,199/month · Multi-clinic is custom. Prices exclude GST; 12 months costs 10 months' price (2 months free).",
                        style: TextStyle(
                          fontSize: 12,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                "After transferring, submit the UTR / transaction ID in the web app under Plan & billing → I've paid, or email your screenshot to gdkntuneer@gmail.com with your clinic name. Your clinic unlocks as soon as the payment is confirmed — usually within a few hours.",
                style: TextStyle(color: scheme.onSurfaceVariant),
              ),
              const SizedBox(height: 12),
              Text(
                'Signed in as $email',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  color: scheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: onSignOut,
                icon: const Icon(Icons.logout_rounded),
                label: const Text('Sign out'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BankRow extends StatelessWidget {
  const _BankRow(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

const _modules = [
  _Module('Patients', 'Registry, search, CSV import', 'Ready',
      Icons.people_alt_outlined,
      route: '/patients'),
  _Module('Appointments', 'Day queue, status, email reminders', 'Ready',
      Icons.calendar_month_outlined,
      route: '/appointments'),
  _Module('Visits & Rx', 'Notes and prescription PDF', 'Web only',
      Icons.description_outlined),
  _Module('Billing', 'Invoices, payments, dues', 'Ready',
      Icons.receipt_long_outlined,
      route: '/billing'),
  _Module('Reports', 'Daily collections', 'Web only', Icons.bar_chart_outlined),
];
