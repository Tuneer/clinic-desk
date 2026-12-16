import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../format.dart';

const Map<String, String> methodLabels = {
  'cash': 'Cash',
  'upi': 'UPI',
  'card': 'Card',
  'bank_transfer': 'Bank transfer',
  'other': 'Other',
};

class _BillingData {
  const _BillingData({required this.invoices});

  final List<Map<String, dynamic>> invoices;
}

class BillingPage extends StatefulWidget {
  const BillingPage({super.key});

  @override
  State<BillingPage> createState() => _BillingPageState();
}

class _BillingPageState extends State<BillingPage> {
  late Future<_BillingData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_BillingData> _load() async {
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

    final rows = await client
        .from('invoices')
        .select(
            'id, invoice_no, status, total, amount_paid, issued_at, patients(full_name)')
        .eq('clinic_id', member['clinic_id'] as String)
        .order('issued_at', ascending: false)
        .limit(50);

    return _BillingData(
      invoices: List<Map<String, dynamic>>.from(rows as List),
    );
  }

  void _reload() {
    setState(() => _future = _load());
  }

  Future<void> _openInvoice(Map<String, dynamic> invoice) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => InvoiceDetailPage(invoiceId: invoice['id'] as String),
      ),
    );
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Billing')),
      body: FutureBuilder<_BillingData>(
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
                  'Could not load invoices.\n${snapshot.error}',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          final invoices = snapshot.data!.invoices;
          if (invoices.isEmpty) {
            return Center(
              child: Text(
                'No invoices yet.\nCreate one from the web desk.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            );
          }

          var outstanding = 0.0;
          for (final inv in invoices) {
            if (inv['status'] == 'unpaid' || inv['status'] == 'partial') {
              final due =
                  (inv['total'] as num) - (inv['amount_paid'] as num);
              if (due > 0) outstanding += due;
            }
          }

          return RefreshIndicator(
            onRefresh: () async {
              _reload();
              await _future;
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Outstanding',
                                style: TextStyle(
                                  fontSize: 13,
                                  color: Theme.of(context)
                                      .colorScheme
                                      .onSurfaceVariant,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                inr(outstanding),
                                style: const TextStyle(
                                  fontSize: 24,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          '${invoices.length} invoices',
                          style: TextStyle(
                            color: Theme.of(context)
                                .colorScheme
                                .onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                ...invoices.map((inv) => _InvoiceCard(
                      invoice: inv,
                      onTap: () => _openInvoice(inv),
                    )),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _InvoiceCard extends StatelessWidget {
  const _InvoiceCard({required this.invoice, required this.onTap});

  final Map<String, dynamic> invoice;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final total = invoice['total'] as num;
    final paid = invoice['amount_paid'] as num;
    final due = (total - paid) < 0 ? 0.0 : (total - paid);
    final patient = invoice['patients'] as Map<String, dynamic>?;
    final issued = DateTime.parse(invoice['issued_at'] as String);

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        title: Text(
          invoice['invoice_no'] as String,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(
          '${patient?['full_name'] ?? '—'} · ${fmtDateIst(issued, withYear: true)}',
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(
              inr(total),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 2),
            Text(
              due > 0 ? 'Due ${inr(due)}' : 'Settled',
              style: TextStyle(
                fontSize: 12,
                color: due > 0 ? scheme.error : scheme.primary,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InvoiceDetail {
  const _InvoiceDetail({
    required this.clinicId,
    required this.invoice,
    required this.items,
    required this.payments,
  });

  final String clinicId;
  final Map<String, dynamic> invoice;
  final List<Map<String, dynamic>> items;
  final List<Map<String, dynamic>> payments;
}

class InvoiceDetailPage extends StatefulWidget {
  const InvoiceDetailPage({super.key, required this.invoiceId});

  final String invoiceId;

  @override
  State<InvoiceDetailPage> createState() => _InvoiceDetailPageState();
}

class _InvoiceDetailPageState extends State<InvoiceDetailPage> {
  final _amount = TextEditingController();
  final _reference = TextEditingController();
  String _method = 'cash';
  bool _saving = false;
  bool _amountPrefilled = false;
  late Future<_InvoiceDetail> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<_InvoiceDetail> _load() async {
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

    final results = await Future.wait([
      client
          .from('invoices')
          .select(
              'id, invoice_no, status, subtotal, tax_rate, tax_amount, total, amount_paid, issued_at, patients(full_name, phone)')
          .eq('id', widget.invoiceId)
          .single(),
      client
          .from('invoice_items')
          .select('id, description, qty, unit_price, line_total')
          .eq('invoice_id', widget.invoiceId)
          .order('position'),
      client
          .from('payments')
          .select('id, amount, method, reference, paid_at')
          .eq('invoice_id', widget.invoiceId)
          .order('paid_at', ascending: false),
    ]);

    final detail = _InvoiceDetail(
      clinicId: member['clinic_id'] as String,
      invoice: Map<String, dynamic>.from(results[0] as Map),
      items: List<Map<String, dynamic>>.from(results[1] as List),
      payments: List<Map<String, dynamic>>.from(results[2] as List),
    );

    if (!_amountPrefilled) {
      final due = (detail.invoice['total'] as num) -
          (detail.invoice['amount_paid'] as num);
      if (due > 0) _amount.text = due.toStringAsFixed(2);
      _amountPrefilled = true;
    }
    return detail;
  }

  void _reload() {
    setState(() => _future = _load());
  }

  Future<void> _recordPayment(_InvoiceDetail detail) async {
    final amount = double.tryParse(_amount.text.trim()) ?? 0;
    if (amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter an amount greater than zero')),
      );
      return;
    }
    setState(() => _saving = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      final reference = _reference.text.trim();
      await client.from('payments').insert({
        'invoice_id': widget.invoiceId,
        'clinic_id': detail.clinicId,
        'amount': amount,
        'method': _method,
        'reference': reference.isEmpty ? null : reference,
        'recorded_by': user?.id,
      });

      final payments = await client
          .from('payments')
          .select('amount')
          .eq('invoice_id', widget.invoiceId);
      final paid = payments.fold<double>(
        0,
        (sum, p) => sum + (p['amount'] as num).toDouble(),
      );
      final total = (detail.invoice['total'] as num).toDouble();
      final status =
          paid <= 0 ? 'unpaid' : paid + 0.005 < total ? 'partial' : 'paid';
      await client.from('invoices').update({
        'amount_paid': paid,
        'status': status,
      }).eq('id', widget.invoiceId);

      _reference.clear();
      _amountPrefilled = false;
      _reload();
      messenger.showSnackBar(const SnackBar(content: Text('Payment recorded')));
    } on PostgrestException catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(dbErrorMessage(e.code, e.message))),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(title: const Text('Invoice')),
      body: FutureBuilder<_InvoiceDetail>(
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
                  'Could not load invoice.\n${snapshot.error}',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          final detail = snapshot.data!;
          final inv = detail.invoice;
          final patient = inv['patients'] as Map<String, dynamic>?;
          final total = (inv['total'] as num).toDouble();
          final paid = (inv['amount_paid'] as num).toDouble();
          final due = (total - paid) < 0 ? 0.0 : (total - paid);
          final issued = DateTime.parse(inv['issued_at'] as String);

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: [
              Text(
                inv['invoice_no'] as String,
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Text(
                '${patient?['full_name'] ?? 'Patient'}'
                '${patient?['phone'] != null ? ' · ${patient?['phone']}' : ''}'
                ' · Issued ${fmtDateIst(issued, withYear: true)}',
                style: TextStyle(color: scheme.onSurfaceVariant),
              ),
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: _InvoiceStatusChip(status: inv['status'] as String),
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      ...detail.items.map(
                        (it) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      it['description'] as String,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                                    Text(
                                      '${(it['qty'] as num).toStringAsFixed(0)} × ${inr((it['unit_price'] as num))}',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: scheme.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                inr((it['line_total'] as num)),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const Divider(),
                      _TotalRow(label: 'Subtotal', value: inr((inv['subtotal'] as num))),
                      _TotalRow(
                        label: 'Tax (${(inv['tax_rate'] as num).toStringAsFixed(0)}%)',
                        value: inr((inv['tax_amount'] as num)),
                      ),
                      _TotalRow(
                        label: 'Total',
                        value: inr(total),
                        bold: true,
                      ),
                      _TotalRow(
                        label: 'Paid',
                        value: '− ${inr(paid)}',
                      ),
                      _TotalRow(
                        label: 'Due',
                        value: inr(due),
                        bold: true,
                        color: due > 0 ? scheme.error : scheme.primary,
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              if (due > 0) ...[
                Text(
                  'Record payment',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextField(
                          controller: _amount,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Amount',
                            prefixText: '₹ ',
                          ),
                        ),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String>(
                          initialValue: _method,
                          decoration:
                              const InputDecoration(labelText: 'Method'),
                          items: methodLabels.entries
                              .map(
                                (e) => DropdownMenuItem(
                                  value: e.key,
                                  child: Text(e.value),
                                ),
                              )
                              .toList(),
                          onChanged: (v) =>
                              setState(() => _method = v ?? 'cash'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _reference,
                          decoration: const InputDecoration(
                            labelText: 'Reference',
                            hintText: 'UPI ref / receipt no.',
                          ),
                        ),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed:
                              _saving ? null : () => _recordPayment(detail),
                          child: _saving
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Text('Save payment'),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
              ] else ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Icon(Icons.check_circle, color: scheme.primary),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            'Invoice settled · ${inr(paid)} collected in full.',
                            style: const TextStyle(fontWeight: FontWeight.w500),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              Text(
                'Payments',
                style: Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              if (detail.payments.isEmpty)
                Text(
                  'No payments recorded yet.',
                  style: TextStyle(color: scheme.onSurfaceVariant),
                )
              else
                Card(
                  child: Column(
                    children: detail.payments
                        .map(
                          (p) => ListTile(
                            title: Text(
                              methodLabels[p['method']] ?? p['method'] as String,
                            ),
                            subtitle: Text(
                              '${fmtDateIst(DateTime.parse(p['paid_at'] as String), withYear: true)} · ${fmtTimeIst(DateTime.parse(p['paid_at'] as String))}'
                              '${p['reference'] != null ? ' · ${p['reference']}' : ''}',
                            ),
                            trailing: Text(
                              inr((p['amount'] as num)),
                              style: const TextStyle(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        )
                        .toList(),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _TotalRow extends StatelessWidget {
  const _TotalRow({
    required this.label,
    required this.value,
    this.bold,
    this.color,
  });

  final String label;
  final String value;
  final bool? bold;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      fontWeight: bold == true ? FontWeight.w700 : FontWeight.w400,
      color: color,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: style),
          Text(value, style: style),
        ],
      ),
    );
  }
}

class _InvoiceStatusChip extends StatelessWidget {
  const _InvoiceStatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final (bg, fg) = switch (status) {
      'paid' => (const Color(0xFFCCFBF1), const Color(0xFF115E59)),
      'partial' => (const Color(0xFFE0F2FE), const Color(0xFF0369A1)),
      'unpaid' => (const Color(0xFFFEF3C7), const Color(0xFF92400E)),
      'void' => (const Color(0xFFFEE2E2), const Color(0xFFB91C1C)),
      _ => (scheme.surfaceContainerHighest, scheme.onSurfaceVariant),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        status,
        style: TextStyle(color: fg, fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }
}
