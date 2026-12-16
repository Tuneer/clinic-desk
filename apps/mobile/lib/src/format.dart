const Duration istOffset = Duration(hours: 5, minutes: 30);

const List<String> _monthsShort = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const List<String> _weekdays = [
  'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
];

/// Current wall-clock time in IST.
DateTime istNow() => DateTime.now().toUtc().add(istOffset);

/// Converts a UTC instant to IST wall-clock time.
DateTime toIst(DateTime instant) => instant.toUtc().add(istOffset);

/// UTC instant for 00:00 IST on the given IST calendar date.
DateTime istDayStartUtc(DateTime istDate) =>
    DateTime.utc(istDate.year, istDate.month, istDate.day).subtract(istOffset);

/// IST calendar date (midnight) for an instant.
DateTime istDateOnly(DateTime instant) {
  final ist = toIst(instant);
  return DateTime(ist.year, ist.month, ist.day);
}

String fmtTimeIst(DateTime instant) {
  final ist = toIst(instant);
  final hour12 = ist.hour % 12 == 0 ? 12 : ist.hour % 12;
  final minute = ist.minute.toString().padLeft(2, '0');
  return '$hour12:$minute ${ist.hour < 12 ? 'AM' : 'PM'}';
}

String fmtDateIst(DateTime instant, {bool withYear = false}) {
  final ist = toIst(instant);
  final base = '${ist.day.toString().padLeft(2, '0')} ${_monthsShort[ist.month - 1]}';
  return withYear ? '$base ${ist.year}' : base;
}

String fmtDayLabel(DateTime istDate) {
  final weekday = _weekdays[istDate.weekday - 1];
  return '$weekday, ${istDate.day} ${_monthsShort[istDate.month - 1]} ${istDate.year}';
}

/// Turns a PostgREST error into a message that makes sense to clinic staff.
String dbErrorMessage(String? code, String message) {
  if (code == '42501') {
    return 'Your clinic trial or plan has ended. Renew in Plan & billing on the web app, or email gdkntuneer@gmail.com, to continue.';
  }
  return message;
}

String inr(num value) {
  final fixed = value % 1 == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(2);
  final parts = fixed.split('.');
  final intPart = parts[0];
  String grouped;
  if (intPart.length > 3) {
    final last3 = intPart.substring(intPart.length - 3);
    var rest = intPart.substring(0, intPart.length - 3);
    final chunks = <String>[];
    while (rest.length > 2) {
      chunks.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) chunks.insert(0, rest);
    grouped = '${chunks.join(',')},$last3';
  } else {
    grouped = intPart;
  }
  return '₹$grouped${parts.length > 1 ? '.${parts[1]}' : ''}';
}
