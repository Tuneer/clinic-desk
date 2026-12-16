import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'appointments/appointments_page.dart';
import 'auth/login_page.dart';
import 'billing/billing_page.dart';
import 'config.dart';
import 'home/home_page.dart';
import 'patients/patients_page.dart';
import 'setup/setup_page.dart';
import 'theme.dart';

class ClinicDeskApp extends StatefulWidget {
  const ClinicDeskApp({super.key});

  @override
  State<ClinicDeskApp> createState() => _ClinicDeskAppState();
}

class _ClinicDeskAppState extends State<ClinicDeskApp> {
  late final GoRouter _router = GoRouter(
    initialLocation: '/',
    redirect: (context, state) {
      if (!SupabaseConfig.isConfigured) {
        return state.matchedLocation == '/setup' ? null : '/setup';
      }
      final loggedIn = Supabase.instance.client.auth.currentSession != null;
      final onLogin = state.matchedLocation == '/login';
      if (!loggedIn) return onLogin ? null : '/login';
      if (onLogin) return '/';
      return null;
    },
    routes: [
      GoRoute(path: '/', builder: (_, _) => const HomePage()),
      GoRoute(path: '/patients', builder: (_, _) => const PatientsPage()),
      GoRoute(
        path: '/appointments',
        builder: (_, _) => const AppointmentsPage(),
      ),
      GoRoute(path: '/billing', builder: (_, _) => const BillingPage()),
      GoRoute(path: '/login', builder: (_, _) => const LoginPage()),
      GoRoute(path: '/setup', builder: (_, _) => const SetupPage()),
    ],
  );

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'ClinicDesk',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      routerConfig: _router,
    );
  }
}
