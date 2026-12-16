import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../format.dart';

class _AppointmentsData {
  const _AppointmentsData({
    required this.clinicId,
    required this.clinicName,
    required this.reminderHours,
    required this.appointments,
    required this.patients,
  });

  final String clinicId;
  final String clinicName;
  final int reminderHours;
  final List<Map<String, dynamic>> appointments;
  final List<Map<String, dynamic>> patients;
}

class AppointmentsPage extends StatefulWidget {
  const AppointmentsPage({super.key});

  @override
  State<AppointmentsPage> createState() => _AppointmentsPageState();
}

class _AppointmentsPageState extends State<AppointmentsPage> {
  late DateTime _day; // IST calendar date
  late Future<_AppointmentsData> _future;

  @override
  void initState() {
    super.initState();
    final now = istNow();
    _day = DateTime(now.year, now.month, now.day);
    _future = _load();
  }

  Future<_AppointmentsData> _load() async {
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null) throw StateError('Not signed in');

    final member = await client
        .from('clinic_members')
        .select('clinic_id, clinics(name, reminder_hours_before)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();
    if (member == null) throw StateError('Create a clinic first');

    final clinicId = member['clinic_id'] as String;
    final clinic = member['clinics'] as Map<String, dynamic>?;
    final start = istDayStartUtc(_day);
    final end = start.add(const Duration(days: 1));

    final results = await Future.wait([
      client
          .from('appointments')
          .select(
              'id, scheduled_at, duration_minutes, status, reason, patients(full_name, phone)')
          .eq('clinic_id', clinicId)
          .gte('scheduled_at', start.toIso8601String())
          .lt('scheduled_at', end.toIso8601String())
          .order('scheduled_at'),
      client
          .from('patients')
          .select('id, full_name, phone, email')
          .eq('clinic_id', clinicId)
          .filter('archived_at', 'is', null)
          .order('full_name')
          .limit(300),
    ]);

    return _AppointmentsData(
      clinicId: clinicId,
      clinicName: clinic?['name'] as String? ?? 'Clinic',
      reminderHours: (clinic?['reminder_hours_before'] as num?)?.toInt() ?? 24,
      appointments: List<Map<String, dynamic>>.from(results[0] as List),
      patients: List<Map<String, dynamic>>.from(results[1] as List),
    );
  }

  void _reload() {
    setState(() => _future = _load());
  }

  void _shiftDay(int days) {
    setState(() {
      _day = _day.add(Duration(days: days));
      _future = _load();
    });
  }

  void _goToday() {
    final now = istNow();
    setState(() {
      _day = DateTime(now.year, now.month, now.day);
      _future = _load();
    });
  }

  Future<void> _setStatus(
    Map<String, dynamic> appt,
    String status,
    String label,
  ) async {
    final client = Supabase.instance.client;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await client
          .from('appointments')
          .update({'status': status}).eq('id', appt['id'] as String);
      if (status == 'cancelled') {
        await client
            .from('reminders')
            .update({'status': 'cancelled'})
            .eq('appointment_id', appt['id'] as String)
            .eq('status', 'pending');
      }
      _reload();
      messenger.showSnackBar(SnackBar(content: Text('Appointment $label')));
    } on PostgrestException catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(dbErrorMessage(e.code, e.message))),
      );
    }
  }

  Future<void> _showBookSheet(_AppointmentsData data) async {
    final messenger = ScaffoldMessenger.of(context);
    final reminderQueued = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _BookSheet(day: _day, data: data),
    );
    if (reminderQueued != null) {
      _reload();
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            reminderQueued
                ? 'Appointment booked · email reminder queued'
                : 'Appointment booked · add an email to send a reminder',
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final isToday = _day == _dateOnly(istNow());

    return Scaffold(
      appBar: AppBar(title: const Text('Appointments')),
      floatingActionButton: FutureBuilder<_AppointmentsData>(
        future: _future,
        builder: (context, snapshot) {
          final data = snapshot.data;
          if (data == null) return const SizedBox.shrink();
          return FloatingActionButton.extended(
            onPressed: () => _showBookSheet(data),
            icon: const Icon(Icons.add),
            label: const Text('Book'),
          );
        },
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
            child: Row(
              children: [
                IconButton(
                  tooltip: 'Previous day',
                  onPressed: () => _shiftDay(-1),
                  icon: const Icon(Icons.chevron_left),
                ),
                Expanded(
                  child: Text(
                    fmtDayLabel(_day),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                IconButton(
                  tooltip: 'Next day',
                  onPressed: () => _shiftDay(1),
                  icon: const Icon(Icons.chevron_right),
                ),
                if (!isToday)
                  TextButton(
                    onPressed: _goToday,
                    child: const Text('Today'),
                  ),
              ],
            ),
          ),
          Expanded(
            child: FutureBuilder<_AppointmentsData>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState != ConnectionState.done) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(
                        'Could not load appointments.\n${snapshot.error}',
                        textAlign: TextAlign.center,
                      ),
                    ),
                  );
                }

                final data = snapshot.data!;
                if (data.appointments.isEmpty) {
                  return Center(
                    child: Text(
                      'Nothing booked for this day.',
                      style: TextStyle(color: scheme.onSurfaceVariant),
                    ),
                  );
                }

                return RefreshIndicator(
                  onRefresh: () async {
                    _reload();
                    await _future;
                  },
                  child: ListView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                    itemCount: data.appointments.length,
                    itemBuilder: (context, i) =>
                        _AppointmentCard(
                          appointment: data.appointments[i],
                          onAction: _setStatus,
                        ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

DateTime _dateOnly(DateTime dt) => DateTime(dt.year, dt.month, dt.day);

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.appointment, required this.onAction});

  final Map<String, dynamic> appointment;
  final Future<void> Function(Map<String, dynamic>, String, String) onAction;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final status = appointment['status'] as String;
    final scheduled = DateTime.parse(appointment['scheduled_at'] as String);
    final patient = appointment['patients'] as Map<String, dynamic>?;
    final reason = appointment['reason'] as String?;
    final phone = patient?['phone'] as String?;

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 68,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        fmtTimeIst(scheduled),
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      Text(
                        '${appointment['duration_minutes']} min',
                        style: TextStyle(
                          fontSize: 12,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        patient?['full_name'] as String? ?? 'Unknown patient',
                        style: const TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 15,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        [?phone, ?reason].join(' · '),
                        style: TextStyle(
                          fontSize: 12,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                _StatusChip(status: status),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              alignment: WrapAlignment.end,
              children: [
                if (status == 'booked')
                  _ActionChip(
                    label: 'Confirm',
                    onTap: () => onAction(appointment, 'confirmed', 'confirmed'),
                  ),
                if (status == 'booked' || status == 'confirmed')
                  _ActionChip(
                    label: 'Check in',
                    onTap: () =>
                        onAction(appointment, 'checked_in', 'checked in'),
                  ),
                if (status == 'checked_in')
                  _ActionChip(
                    label: 'Done',
                    onTap: () =>
                        onAction(appointment, 'completed', 'completed'),
                  ),
                if (status == 'booked' ||
                    status == 'confirmed' ||
                    status == 'checked_in')
                  _ActionChip(
                    label: 'Cancel',
                    danger: true,
                    onTap: () => onAction(appointment, 'cancelled', 'cancelled'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _ActionChip extends StatelessWidget {
  const _ActionChip({required this.label, required this.onTap, this.danger});

  final String label;
  final VoidCallback onTap;
  final bool? danger;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final color = danger == true ? scheme.error : scheme.primary;
    return OutlinedButton(
      onPressed: onTap,
      style: OutlinedButton.styleFrom(
        foregroundColor: color,
        side: BorderSide(color: color.withValues(alpha: 0.35)),
        visualDensity: VisualDensity.compact,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        minimumSize: const Size(0, 32),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
      child: Text(label),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final (bg, fg) = switch (status) {
      'confirmed' => (const Color(0xFFE0F2FE), const Color(0xFF0369A1)),
      'checked_in' => (const Color(0xFFFEF3C7), const Color(0xFF92400E)),
      'completed' => (scheme.surfaceContainerHighest, scheme.onSurfaceVariant),
      'cancelled' || 'no_show' => (
          const Color(0xFFFEE2E2),
          const Color(0xFFB91C1C),
        ),
      _ => (const Color(0xFFCCFBF1), const Color(0xFF115E59)),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        status.replaceAll('_', ' '),
        style: TextStyle(
          color: fg,
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _BookSheet extends StatefulWidget {
  const _BookSheet({required this.day, required this.data});

  final DateTime day;
  final _AppointmentsData data;

  @override
  State<_BookSheet> createState() => _BookSheetState();
}

class _BookSheetState extends State<_BookSheet> {
  final _reason = TextEditingController();
  String? _patientId;
  TimeOfDay _time = const TimeOfDay(hour: 10, minute: 0);
  int _duration = 15;
  bool _saving = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pickTime() async {
    final picked = await showTimePicker(context: context, initialTime: _time);
    if (picked != null) setState(() => _time = picked);
  }

  Future<void> _save() async {
    if (_patientId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Pick a patient first')),
      );
      return;
    }
    setState(() => _saving = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) throw StateError('Not signed in');

      final scheduled = DateTime.utc(
        widget.day.year,
        widget.day.month,
        widget.day.day,
        _time.hour,
        _time.minute,
      ).subtract(istOffset);

      final sameDay = await client
          .from('appointments')
          .select('scheduled_at, duration_minutes')
          .eq('clinic_id', widget.data.clinicId)
          .eq('doctor_id', user.id)
          .gte('scheduled_at', istDayStartUtc(widget.day).toIso8601String())
          .lt(
            'scheduled_at',
            istDayStartUtc(widget.day)
                .add(const Duration(days: 1))
                .toIso8601String(),
          )
          .inFilter('status', ['booked', 'confirmed', 'checked_in']);

      final startMs = scheduled.millisecondsSinceEpoch;
      final endMs = startMs + _duration * 60000;
      final clash = sameDay.any((a) {
        final aStart =
            DateTime.parse(a['scheduled_at'] as String).millisecondsSinceEpoch;
        final aEnd = aStart + (a['duration_minutes'] as int) * 60000;
        return aStart < endMs && startMs < aEnd;
      });
      if (clash) throw StateError('That slot overlaps an existing appointment');

      final reason = _reason.text.trim();
      final inserted = await client
          .from('appointments')
          .insert({
            'clinic_id': widget.data.clinicId,
            'patient_id': _patientId,
            'doctor_id': user.id,
            'scheduled_at': scheduled.toIso8601String(),
            'duration_minutes': _duration,
            'reason': reason.isEmpty ? null : reason,
            'created_by': user.id,
          })
          .select('id')
          .single();

      final patient = widget.data.patients
          .firstWhere((p) => p['id'] == _patientId);
      final email = ((patient['email'] as String?) ?? '').trim();
      final phone = patient['phone'] as String?;
      var reminderQueued = false;
      if (email.isNotEmpty) {
        final dueAtMs = scheduled.millisecondsSinceEpoch -
                widget.data.reminderHours * 3600000 <
                DateTime.now().millisecondsSinceEpoch
            ? DateTime.now().millisecondsSinceEpoch
            : scheduled.millisecondsSinceEpoch -
                widget.data.reminderHours * 3600000;
        final dueAt = DateTime.fromMillisecondsSinceEpoch(dueAtMs).toUtc();
        final timeLabel = fmtTimeIst(scheduled);
        final dateLabel = fmtDateIst(scheduled);
        await client.from('reminders').insert({
          'clinic_id': widget.data.clinicId,
          'appointment_id': inserted['id'],
          'channel': 'email',
          'recipient_email': email,
          'recipient_phone': phone,
          'template_key': 'appointment_reminder',
          'payload': {
            'patient_name': patient['full_name'],
            'appointment_at': scheduled.toIso8601String(),
            'message':
                'Hi ${patient['full_name']}, this is a reminder for your appointment at ${widget.data.clinicName} on $dateLabel at $timeLabel. Reply to reschedule.',
          },
          'scheduled_at': dueAt.toIso8601String(),
          'status': 'pending',
        });
        reminderQueued = true;
      }
      if (mounted) Navigator.of(context).pop(reminderQueued);
    } on PostgrestException catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(dbErrorMessage(e.code, e.message))),
      );
    } on StateError catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.viewInsetsOf(context).bottom;
    final selected = _patientId == null
        ? const <Map<String, dynamic>>[]
        : widget.data.patients
            .where((p) => p['id'] == _patientId)
            .toList();
    final selectedHasEmail = selected.isNotEmpty &&
        (((selected.first['email'] as String?) ?? '').trim().isNotEmpty);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Book appointment',
              style: Theme.of(context)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              fmtDayLabel(widget.day),
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              initialValue: _patientId,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Patient *'),
              items: widget.data.patients
                  .map(
                    (p) => DropdownMenuItem(
                      value: p['id'] as String,
                      child: Text(
                        '${p['full_name']} · ${p['phone']}',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  )
                  .toList(),
              onChanged: (v) => setState(() => _patientId = v),
            ),
            if (_patientId != null && !selectedHasEmail) ...[
              const SizedBox(height: 6),
              Text(
                'No email on file for this patient — no reminder will be sent. Add their email on the web app to enable reminders.',
                style: TextStyle(
                  fontSize: 12,
                  color: Theme.of(context).colorScheme.error,
                ),
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _pickTime,
                    icon: const Icon(Icons.schedule),
                    label: Text(_time.format(context)),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: DropdownButtonFormField<int>(
                    initialValue: _duration,
                    decoration: const InputDecoration(labelText: 'Duration'),
                    items: const [10, 15, 20, 30, 45, 60]
                        .map(
                          (m) => DropdownMenuItem(
                            value: m,
                            child: Text('$m min'),
                          ),
                        )
                        .toList(),
                    onChanged: (v) =>
                        setState(() => _duration = v ?? 15),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _reason,
              decoration: const InputDecoration(
                labelText: 'Reason',
                hintText: 'Follow-up, fever…',
              ),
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
                  : const Text('Book appointment'),
            ),
          ],
        ),
      ),
    );
  }
}
