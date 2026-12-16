import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../format.dart';

class _PatientsData {
  const _PatientsData({required this.clinicName, required this.patients});

  final String clinicName;
  final List<Map<String, dynamic>> patients;
}

class PatientsPage extends StatefulWidget {
  const PatientsPage({super.key});

  @override
  State<PatientsPage> createState() => _PatientsPageState();
}

class _PatientsPageState extends State<PatientsPage> {
  final _search = TextEditingController();
  late Future<_PatientsData> _future;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<_PatientsData> _load() async {
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null) throw StateError('Not signed in');

    final member = await client
        .from('clinic_members')
        .select('clinic_id, clinics(name)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();
    if (member == null) throw StateError('Create a clinic first');

    final rows = await client
        .from('patients')
        .select('id, full_name, phone, email, gender')
        .eq('clinic_id', member['clinic_id'] as String)
        .filter('archived_at', 'is', null)
        .order('full_name')
        .limit(300);

    final clinic = member['clinics'] as Map<String, dynamic>?;
    return _PatientsData(
      clinicName: clinic?['name'] as String? ?? 'Clinic',
      patients: List<Map<String, dynamic>>.from(rows as List),
    );
  }

  void _reload() {
    setState(() => _future = _load());
  }

  Future<void> _showAddSheet() async {
    final messenger = ScaffoldMessenger.of(context);
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (context) => const _AddPatientSheet(),
    );
    if (added == true) {
      _reload();
      messenger.showSnackBar(const SnackBar(content: Text('Patient added')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Patients')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _showAddSheet,
        icon: const Icon(Icons.person_add_alt_1),
        label: const Text('Add'),
      ),
      body: FutureBuilder<_PatientsData>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text('Could not load patients.\n${snapshot.error}'),
              ),
            );
          }

          final data = snapshot.data!;
          final q = _query.trim().toLowerCase();
          final patients = q.isEmpty
              ? data.patients
              : data.patients
                  .where((p) =>
                      (p['full_name'] as String).toLowerCase().contains(q) ||
                      (p['phone'] as String).contains(q) ||
                      ((p['email'] as String?) ?? '').toLowerCase().contains(q))
                  .toList();

          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: TextField(
                  controller: _search,
                  onChanged: (v) => setState(() => _query = v),
                  decoration: InputDecoration(
                    hintText: 'Search name, phone or email',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _query.isEmpty
                        ? null
                        : IconButton(
                            icon: const Icon(Icons.clear),
                            onPressed: () {
                              _search.clear();
                              setState(() => _query = '');
                            },
                          ),
                  ),
                ),
              ),
              Expanded(
                child: patients.isEmpty
                    ? Center(
                        child: Text(
                          data.patients.isEmpty
                              ? 'No patients yet. Tap Add to create the first one.'
                              : 'No matches for "$_query".',
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.onSurfaceVariant,
                          ),
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                        itemCount: patients.length,
                        itemBuilder: (context, i) {
                          final p = patients[i];
                          final gender = p['gender'] as String?;
                          final email = (p['email'] as String?) ?? '';
                          return Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              leading: CircleAvatar(
                                child: Text((p['full_name'] as String)
                                    .substring(0, 1)
                                    .toUpperCase()),
                              ),
                              title: Text(p['full_name'] as String),
                              subtitle: Text(
                                [
                                  p['phone'] as String,
                                  if (email.isNotEmpty) email,
                                  ?gender,
                                ].join(' · '),
                              ),
                            ),
                          );
                        },
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _AddPatientSheet extends StatefulWidget {
  const _AddPatientSheet();

  @override
  State<_AddPatientSheet> createState() => _AddPatientSheetState();
}

class _AddPatientSheetState extends State<_AddPatientSheet> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _notes = TextEditingController();
  String? _gender;
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _email.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) throw StateError('Not signed in');

      final member = await client
          .from('clinic_members')
          .select('clinic_id')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .maybeSingle();
      if (member == null) throw StateError('Create a clinic first');

      final notes = _notes.text.trim();
      final email = _email.text.trim().toLowerCase();
      await client.from('patients').insert({
        'clinic_id': member['clinic_id'] as String,
        'full_name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'email': email.isEmpty ? null : email,
        'gender': _gender,
        'notes': notes.isEmpty ? null : notes,
        'created_by': user.id,
      });
      if (mounted) Navigator.of(context).pop(true);
    } on PostgrestException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(dbErrorMessage(e.code, e.message))),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + bottom),
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'New patient',
              style: Theme.of(context)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _name,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Full name *'),
              validator: (v) =>
                  (v == null || v.trim().length < 2) ? 'Enter a name' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone *'),
              validator: (v) =>
                  (v == null || v.trim().isEmpty) ? 'Enter a phone' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autocorrect: false,
              decoration: const InputDecoration(
                labelText: 'Email',
                helperText: 'Used to send appointment reminders',
              ),
              validator: (v) {
                final s = (v ?? '').trim();
                if (s.isEmpty) return null;
                final ok =
                    RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(s);
                return ok ? null : 'Enter a valid email';
              },
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _gender,
              decoration: const InputDecoration(labelText: 'Gender'),
              items: const [
                DropdownMenuItem(value: 'male', child: Text('Male')),
                DropdownMenuItem(value: 'female', child: Text('Female')),
                DropdownMenuItem(value: 'other', child: Text('Other')),
              ],
              onChanged: (v) => setState(() => _gender = v),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _notes,
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'Notes'),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Save patient'),
            ),
          ],
        ),
      ),
    );
  }
}
