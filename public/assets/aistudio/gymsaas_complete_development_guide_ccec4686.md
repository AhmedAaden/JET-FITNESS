# GYMSAAS: Complete Development Guide

**Flutter · Django · PostgreSQL · Payment APIs · Web Admin**  
*Full-Stack SaaS Gym Membership Platform — Step-by-Step Architecture, Security & Deployment*  
*Version 1.0 | 2026 Professional Edition*

---

## Table of Contents

| # | Section | Topics |
|---|---|---|
| 1 | Project Overview & Architecture | System design, tech stack, folder structure |
| 2 | Environment Setup | Tools, SDKs, local dev environment |
| 3 | Database Design (PostgreSQL) | Schema, models, migrations, indexing |
| 4 | Django Backend Development | REST API, auth, JWT, permissions |
| 5 | Payment Gateway Integration | Stripe, PayPal, webhooks, security |
| 6 | Enhanced Security Layer | SSL, rate limiting, encryption, OWASP |
| 7 | Flutter Mobile App | UI/UX, state management, API calls |
| 8 | Web Admin Dashboard | Django Admin + React admin panel |
| 9 | Push Notifications & Analytics | FCM, in-app alerts, reporting |
| 10 | Testing Strategy | Unit, integration, E2E testing |
| 11 | CI/CD & Deployment | Docker, GitHub Actions, cloud deploy |
| 12 | Post-Launch & Scaling | Monitoring, scaling, maintenance |

---

## 1. Project Overview & Architecture

*Understanding the full system before building.*

### What We're Building
GymSaaS is a multi-tenant Software-as-a-Service platform that allows gym owners to manage their business operations through a mobile app and a web admin dashboard. Members use Flutter mobile apps to register, purchase plans, track attendance, and manage their profiles. Gym admins control everything from a powerful web dashboard backed by Django and PostgreSQL.

### High-Level Architecture

| Layer | Technology | Role |
|---|---|---|
| Mobile Frontend | Flutter (Dart) | iOS & Android member app |
| Web Admin | Django Admin + React.js | Gym owner control panel |
| API Layer | Django REST Framework | RESTful JSON APIs with JWT auth |
| Database | PostgreSQL 15+ | Relational data, multi-tenant |
| Cache | Redis | Session store, rate limiting, queue |
| Payments | Stripe + PayPal | Subscription billing, webhooks |
| Storage | AWS S3 / Cloudinary | Profile images, documents |
| Notifications | Firebase FCM | Push notifications |
| Deployment | Docker + AWS/GCP | Containerized, auto-scaling |

### Multi-Tenant Strategy
Each gym is a "tenant". Use **schema-per-tenant** in PostgreSQL or a `tenant_id` foreign key on every table. The `django-tenants` library handles routing automatically.

### Key SaaS Features
- Member onboarding & profile management
- Subscription plan tiers (Basic / Pro / Elite)
- QR code gym entry check-in
- Class booking & scheduling
- Trainer assignment & messaging
- Automated billing & invoice generation
- Attendance tracking & analytics
- Push notifications & announcements
- Multi-gym support (franchise mode)
- Real-time dashboard metrics

---

## 2. Environment Setup

*Installing and configuring all required tools.*

### 2.1 Install Core Tools

| Tool | Version | Purpose | Install Source |
|---|---|---|---|
| Python | 3.11+ | Django backend runtime | `python.org` or `pyenv` |
| Flutter SDK | 3.19+ | Mobile app framework | `flutter.dev/docs/get-started` |
| PostgreSQL | 15+ | Primary database | `postgresql.org/download` |
| Redis | 7+ | Cache & Celery broker | `redis.io/download` |
| Docker | 24+ | Containerization | `docker.com/get-started` |
| Node.js | 20+ | Admin frontend (React) | `nodejs.org` |
| Git | Latest | Version control | `git-scm.com` |
| VS Code | Latest | IDE (Flutter + Python) | `code.visualstudio.com` |

### 2.2 Project Folder Structure

```text
gymsaas/
├── backend/                     # Django project
│   ├── config/                  # Settings, URLs, WSGI
│   ├── apps/
│   │   ├── accounts/            # Auth, users, JWT
│   │   ├── gyms/                # Gym tenant management
│   │   ├── members/             # Member profiles, subscriptions
│   │   ├── classes/             # Class scheduling & booking
│   │   ├── payments/            # Stripe / PayPal integration
│   │   ├── notifications/       # FCM push notifications
│   │   └── analytics/           # Reports & dashboard data
│   ├── requirements.txt
│   └── Dockerfile
├── mobile/                      # Flutter app
│   ├── lib/
│   │   ├── core/                # Constants, themes, utils
│   │   ├── services/            # API service layer
│   │   ├── features/            # Feature modules (auth, home, etc.)
│   │   └── main.dart
│   └── pubspec.yaml
├── admin_web/                   # React admin dashboard
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── services/
│   └── package.json
├── docker-compose.yml
└── .github/workflows/           # CI/CD pipelines
```

---

## 3. Database Design (PostgreSQL)

*Schema, models, relationships and indexing.*

PostgreSQL is used for its ACID compliance, JSONB support, and excellent performance with Django ORM. Below are the essential models for the platform.

### 3.1 Django Models — `accounts/models.py`

```python
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLE_CHOICES = [
        ("admin", "Admin"),
        ("member", "Member"),
        ("trainer", "Trainer"),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="member")
    phone = models.CharField(max_length=20, blank=True)
    profile_pic = models.URLField(blank=True)
    gym = models.ForeignKey(
        "gyms.Gym", on_delete=models.SET_NULL, null=True, related_name="users"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["gym", "role"])]
```

### 3.2 Django Models — `members/models.py`

```python
from django.db import models
from accounts.models import User


class MembershipPlan(models.Model):
    gym = models.ForeignKey("gyms.Gym", on_delete=models.CASCADE)
    name = models.CharField(max_length=100)  # Basic / Pro / Elite
    price = models.DecimalField(max_digits=8, decimal_places=2)
    duration_days = models.IntegerField(default=30)
    features = models.JSONField(default=dict)  # {"classes": 10, "pt_sessions": 2}
    stripe_price_id = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)


class Subscription(models.Model):
    STATUS = [
        ("active", "Active"),
        ("expired", "Expired"),
        ("cancelled", "Cancelled"),
        ("paused", "Paused"),
    ]
    member = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="subscriptions"
    )
    plan = models.ForeignKey(MembershipPlan, on_delete=models.PROTECT)
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS, default="active")
    stripe_sub_id = models.CharField(max_length=100, blank=True)
    auto_renew = models.BooleanField(default=True)

    class Meta:
        indexes = [
            models.Index(fields=["member", "status"]),
            models.Index(fields=["end_date"]),
        ]
```

### 3.3 Run Migrations

```bash
python manage.py makemigrations
python manage.py migrate
python manage.py createsuperuser
```

---

## 4. Django Backend Development

*REST API, authentication, serializers, views.*

### 4.1 Install Django Dependencies

```bash
pip install django djangorestframework djangorestframework-simplejwt
pip install django-cors-headers django-filter celery redis
pip install psycopg2-binary python-decouple drf-spectacular
pip install django-tenants stripe boto3 Pillow
```

### 4.2 Settings Configuration (`config/settings.py`)

```python
from datetime import timedelta

INSTALLED_APPS = [
    "django_tenants",
    "rest_framework",
    "rest_framework_simplejwt",
    "corsheaders",
    "drf_spectacular",
    "apps.accounts",
    "apps.members",
    "apps.gyms",
    "apps.payments",
    "apps.notifications",
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "20/min",
        "user": "200/min",
    },
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=60),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}
```

### 4.3 JWT Auth API Endpoints (`apps/accounts/views.py`)

```python
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework import generics, status
from rest_framework.response import Response
from .serializers import RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    permission_classes = ()
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {"message": "Account created", "user_id": user.id},
            status=status.HTTP_201_CREATED,
        )


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user
```

### 4.4 API Endpoints Summary

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/auth/register/` | Create new member account | Public |
| `POST` | `/api/auth/login/` | Login & get JWT tokens | Public |
| `POST` | `/api/auth/refresh/` | Refresh access token | Public |
| `GET` | `/api/auth/profile/` | Get current user profile | JWT |
| `GET` | `/api/members/` | List all members | Admin |
| `POST` | `/api/members/{id}/subscribe/` | Create subscription | JWT |
| `GET` | `/api/plans/` | List membership plans | JWT |
| `POST` | `/api/payments/checkout/` | Initiate payment | JWT |
| `POST` | `/api/payments/webhook/` | Stripe webhook receiver | Stripe-Sig |
| `GET` | `/api/classes/` | List gym classes | JWT |
| `POST` | `/api/classes/{id}/book/` | Book a class slot | JWT |
| `GET` | `/api/analytics/dashboard/` | Admin dashboard metrics | Admin |

---

## 5. Payment Gateway Integration

*Stripe, PayPal, subscriptions and webhooks.*

Use Stripe as the primary gateway (recurring subscriptions, webhooks, strong SCA compliance). Add PayPal as an alternative for one-time payments. Never store raw card data — always use tokenization.

### 5.1 Stripe Subscription Flow (`apps/payments/views.py`)

```python
import stripe
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response

stripe.api_key = settings.STRIPE_SECRET_KEY


class CreateCheckoutSessionView(APIView):
    def post(self, request):
        plan = MembershipPlan.objects.get(id=request.data["plan_id"])
        customer, _ = StripeCustomer.objects.get_or_create(user=request.user)
        if not customer.stripe_id:
            sc = stripe.Customer.create(
                email=request.user.email,
                name=request.user.get_full_name(),
            )
            customer.stripe_id = sc.id
            customer.save()

        session = stripe.checkout.Session.create(
            customer=customer.stripe_id,
            payment_method_types=["card"],
            mode="subscription",
            line_items=[{"price": plan.stripe_price_id, "quantity": 1}],
            success_url=f"{settings.FRONTEND_URL}/success?session={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{settings.FRONTEND_URL}/cancel",
            metadata={"user_id": request.user.id, "plan_id": plan.id},
        )
        return Response({"checkout_url": session.url})
```

### 5.2 Stripe Webhook Handler

```python
class StripeWebhookView(APIView):
    permission_classes = []  # Stripe calls this, not users

    def post(self, request):
        payload = request.body
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE")
        try:
            event = stripe.Webhook.construct_event(
                payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
            )
        except stripe.error.SignatureVerificationError:
            return Response(status=400)

        if event["type"] == "checkout.session.completed":
            session = event["data"]["object"]
            user_id = session["metadata"]["user_id"]
            plan_id = session["metadata"]["plan_id"]
            activate_subscription(user_id, plan_id, session["subscription"])
        elif event["type"] == "customer.subscription.deleted":
            sub_id = event["data"]["object"]["id"]
            Subscription.objects.filter(stripe_sub_id=sub_id).update(
                status="cancelled"
            )
        return Response({"status": "ok"})
```

### 5.3 PayPal Integration

```python
# Install: pip install paypalrestsdk
import paypalrestsdk

paypalrestsdk.configure(
    {
        "mode": "sandbox",  # "live" in production
        "client_id": settings.PAYPAL_CLIENT_ID,
        "client_secret": settings.PAYPAL_SECRET,
    }
)


def create_paypal_payment(amount, currency="USD", description="Gym Membership"):
    payment = paypalrestsdk.Payment(
        {
            "intent": "sale",
            "payer": {"payment_method": "paypal"},
            "redirect_urls": {
                "return_url": f"{settings.FRONTEND_URL}/paypal/success",
                "cancel_url": f"{settings.FRONTEND_URL}/paypal/cancel",
            },
            "transactions": [
                {
                    "amount": {"total": str(amount), "currency": currency},
                    "description": description,
                }
            ],
        }
    )
    if payment.create():
        for link in payment.links:
            if link.rel == "approval_url":
                return link.href
    raise Exception("PayPal payment creation failed")
```

---

## 6. Enhanced Security Layer

*JWT, HTTPS, rate limiting, OWASP compliance.*

### 6.1 Security Checklist

| Category | Measure | Implementation |
|---|---|---|
| Authentication | JWT + Refresh Tokens | `simplejwt` with blacklisting |
| Transport | HTTPS/TLS 1.3 | Let's Encrypt + HSTS headers |
| API Protection | Rate Limiting | DRF throttle + Redis counters |
| Input Validation | Serializer Validation | DRF serializers, regex checks |
| SQL Injection | ORM Only | Never raw SQL; use parameterized queries |
| XSS Prevention | Content Security Policy | `django-csp` middleware |
| CORS | Whitelist Origins | `django-cors-headers` with strict origins |
| Secrets | Environment Variables | `python-decouple`, never commit `.env` |
| Payments | Webhook Signature | Stripe HMAC signature verification |
| File Uploads | Type + Size Validation | Whitelist MIME types, max 5MB |
| Admin | 2FA on Admin Panel | `django-otp` or Google Authenticator |
| Logging | Audit Trail | Log all auth & payment events |
| Dependencies | Regular Updates | `pip-audit` + Dependabot |

### 6.2 Custom Permission Classes (`apps/accounts/permissions.py`)

```python
from rest_framework.permissions import BasePermission


class IsGymAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in [
            "admin",
            "superadmin",
        ]


class IsSameGym(BasePermission):
    def has_object_permission(self, request, view, obj):
        return obj.gym_id == request.user.gym_id


class IsSubscriptionActive(BasePermission):
    message = "Your membership has expired. Please renew to continue."

    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.subscriptions.filter(status="active").exists()
        )
```

### 6.3 Security Headers Middleware (`config/settings.py`)

```python
# Security Headers
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_SSL_REDIRECT = True  # prod only
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"
CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' https://js.stripe.com"
```

---

## 7. Flutter Mobile App

*UI, state management, API integration, payments.*

### 7.1 Create Flutter Project & Add Dependencies

```bash
flutter create gymsaas_mobile
cd gymsaas_mobile
```

```yaml
# pubspec.yaml key dependencies
dependencies:
  flutter_riverpod: ^2.5.1       # State management
  dio: ^5.4.0                    # HTTP client with interceptors
  flutter_secure_storage: ^9.0.0 # Secure JWT token storage
  go_router: ^13.0.0             # Declarative routing
  flutter_stripe: ^10.1.1        # Stripe payment UI
  firebase_messaging: ^14.9.0    # Push notifications
  cached_network_image: ^3.3.1   # Image caching
  intl: ^0.19.0                  # Date/currency formatting
  local_auth: ^2.3.0             # Biometric auth (fingerprint)
  qr_flutter: ^4.1.0             # QR code for gym entry
```

### 7.2 API Service Layer with Dio (`lib/services/api_service.dart`)

```dart
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApiService {
  static const baseUrl = 'https://api.yourgym.com/api';
  final Dio _dio = Dio(
    BaseOptions(baseUrl: baseUrl, connectTimeout: Duration(seconds: 10)),
  );
  final _storage = FlutterSecureStorage();

  ApiService() {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.read(key: 'access_token');
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          if (error.response?.statusCode == 401) {
            await _refreshToken();
            handler.resolve(await _dio.fetch(error.requestOptions));
          } else {
            handler.next(error);
          }
        },
      ),
    );
  }

  Future login(String email, String password) async {
    final res = await _dio.post(
      '/auth/login/',
      data: {'username': email, 'password': password},
    );
    await _storage.write(key: 'access_token', value: res.data['access']);
    await _storage.write(key: 'refresh_token', value: res.data['refresh']);
    return res.data;
  }

  Future getMembershipPlans() async {
    final res = await _dio.get('/plans/');
    return res.data;
  }
}
```

### 7.3 Riverpod State Management (`lib/features/auth/auth_provider.dart`)

```dart
import 'package:flutter_riverpod/flutter_riverpod.dart';

final authProvider = StateNotifierProvider((ref) {
  return AuthNotifier(ref.read(apiServiceProvider));
});

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiService _api;
  AuthNotifier(this._api) : super(AuthState.initial());

  Future login(String email, String password) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final data = await _api.login(email, password);
      state = state.copyWith(isLoading: false, user: User.fromJson(data['user']));
    } catch (e) {
      state = state.copyWith(isLoading: false, error: e.toString());
    }
  }
}
```

### 7.4 Stripe Payment in Flutter (`lib/features/payments/payment_screen.dart`)

```dart
import 'package:flutter_stripe/flutter_stripe.dart';

Future initiatePayment(String planId) async {
  // 1. Get checkout session from Django backend
  final res = await apiService.post(
    '/payments/checkout/',
    data: {'plan_id': planId},
  );
  final clientSecret = res.data['client_secret'];

  // 2. Present payment sheet
  await Stripe.instance.initPaymentSheet(
    paymentSheetParameters: SetupPaymentSheetParameters(
      paymentIntentClientSecret: clientSecret,
      merchantDisplayName: 'GymSaaS',
      style: ThemeMode.dark,
    ),
  );
  await Stripe.instance.presentPaymentSheet();
  // 3. Backend webhook confirms & activates subscription
}
```

---

## 8. Web Admin Dashboard

*Django Admin customization + React admin panel.*

### Two-Layer Admin Approach
- **Layer 1:** Django Admin (superuser / platform ops) — full DB control.
- **Layer 2:** React Admin Panel (gym owners) — business-focused UI with role restrictions.

### 8.1 Customizing Django Admin (`apps/members/admin.py`)

```python
from django.contrib import admin
from .models import Subscription, MembershipPlan


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ["member", "plan", "status", "start_date", "end_date", "auto_renew"]
    list_filter = ["status", "plan__gym", "auto_renew"]
    search_fields = ["member__email", "member__first_name", "stripe_sub_id"]
    readonly_fields = ["stripe_sub_id", "created_at"]
    actions = ["cancel_subscriptions", "send_renewal_reminder"]

    def cancel_subscriptions(self, request, queryset):
        queryset.update(status="cancelled")

    cancel_subscriptions.short_description = "Cancel selected subscriptions"


# Customize admin site branding
admin.site.site_header = "GymSaaS Control Panel"
admin.site.site_title = "GymSaaS Admin"
admin.site.index_title = "Platform Management"
```

### 8.2 React Admin Panel Setup

```bash
npx create-react-app admin_web
cd admin_web
npm install axios react-query recharts @mui/material @mui/icons-material
npm install react-router-dom react-hook-form
```

```jsx
// src/pages/Dashboard.jsx
import { useQuery } from "react-query";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export default function Dashboard() {
  const { data } = useQuery("dashboard", () =>
    axios.get("/api/analytics/dashboard/").then((r) => r.data)
  );
  return (/* Chart & metrics layout */);
}
```

---

## 9. Notifications & Analytics

*Firebase FCM push notifications and reporting.*

### 9.1 Firebase Cloud Messaging (FCM)

```python
# Install: pip install firebase-admin
import firebase_admin
from firebase_admin import credentials, messaging

cred = credentials.Certificate("serviceAccountKey.json")
firebase_admin.initialize_app(cred)


def send_push(token: str, title: str, body: str, data: dict = {}):
    message = messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data=data,
        token=token,
        android=messaging.AndroidConfig(priority="high"),
        apns=messaging.APNSConfig(
            payload=messaging.APNSPayload(aps=messaging.Aps(sound="default", badge=1))
        ),
    )
    return messaging.send(message)


# Usage examples:
send_push(
    member.fcm_token,
    "Membership Expiring",
    "Your plan expires in 3 days. Renew now!",
    {"action": "renew"},
)
send_push(
    member.fcm_token,
    "Class Reminder",
    "Your Yoga class starts in 30 minutes!",
    {"class_id": str(class_id)},
)
```

### 9.2 Automated Notification Tasks (`apps/notifications/tasks.py`)

```python
from celery import shared_task
from datetime import date, timedelta


@shared_task
def send_expiry_reminders():
    expiring = Subscription.objects.filter(
        end_date=date.today() + timedelta(days=3),
        status="active",
        auto_renew=False,
    ).select_related("member")

    for sub in expiring:
        send_push(
            sub.member.fcm_token,
            "Membership Expiring Soon",
            f"Your {sub.plan.name} plan expires in 3 days!",
        )


# Schedule in celery beat (settings.py):
# CELERY_BEAT_SCHEDULE = {
#     'expiry-reminders': {
#         'task': 'apps.notifications.tasks.send_expiry_reminders',
#         'schedule': crontab(hour=9, minute=0),
#     }
# }
```

---

## 10. Testing Strategy

*Unit tests, integration tests, Flutter widget tests.*

### 10.1 Django Backend Testing (`apps/members/tests.py`)

```python
from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model


class SubscriptionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = get_user_model().objects.create_user(
            username="testmember",
            password="SecurePass123!",
            email="test@gym.com",
            role="member",
        )
        self.client.force_authenticate(user=self.user)

    def test_get_plans_authenticated(self):
        response = self.client.get("/api/plans/")
        self.assertEqual(response.status_code, 200)

    def test_register_unauthenticated(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "newuser",
                "email": "new@gym.com",
                "password": "StrongPass123!",
                "first_name": "John",
            },
        )
        self.assertEqual(response.status_code, 201)


# Run: python manage.py test --verbosity=2
```

### 10.2 Flutter Widget Tests (`test/login_screen_test.dart`)

```dart
import 'package:flutter_test/flutter_test.dart';
import 'package:gymsaas_mobile/features/auth/login_screen.dart';

void main() {
  testWidgets('Login screen renders correctly', (WidgetTester tester) async {
    await tester.pumpWidget(MaterialApp(home: LoginScreen()));
    expect(find.byKey(Key('email_field')), findsOneWidget);
    expect(find.byKey(Key('password_field')), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
  });

  testWidgets('Shows error on empty login', (WidgetTester tester) async {
    await tester.pumpWidget(MaterialApp(home: LoginScreen()));
    await tester.tap(find.text('Sign In'));
    await tester.pump();
    expect(find.text('Email is required'), findsOneWidget);
  });
}

// Run: flutter test
```

---

## 11. CI/CD & Deployment

*Docker, GitHub Actions, cloud infrastructure.*

### 11.1 Docker Compose Setup (`docker-compose.yml`)

```yaml
version: '3.9'

services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: gymsaas
      POSTGRES_USER: gymsaas_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}

  backend:
    build: ./backend
    command: gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 4
    env_file: .env
    depends_on: [db, redis]
    volumes:
      - static_files:/app/static

  celery:
    build: ./backend
    command: celery -A config worker --loglevel=info
    env_file: .env
    depends_on: [db, redis]

  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    volumes:
      - static_files:/usr/share/nginx/html/static
      - certbot_certs:/etc/letsencrypt
      - ./nginx.conf:/etc/nginx/conf.d/default.conf

volumes:
  postgres_data: {}
  static_files: {}
  certbot_certs: {}
```

### 11.2 GitHub Actions CI/CD Pipeline (`.github/workflows/deploy.yml`)

```yaml
name: Deploy GymSaaS

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: pip install -r backend/requirements.txt
      - run: cd backend && python manage.py test

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to server
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.SERVER_HOST }}
          username: ${{ secrets.SERVER_USER }}
          key: ${{ secrets.SSH_PRIVATE_KEY }}
          script: |
            cd /app/gymsaas
            git pull origin main
            docker-compose pull
            docker-compose up -d --build
            docker-compose exec backend python manage.py migrate
            docker-compose exec backend python manage.py collectstatic --noinput
```

---

## 12. Post-Launch & Scaling

*Monitoring, performance and growth planning.*

### 12.1 Monitoring Stack

| Tool | Purpose | Setup |
|---|---|---|
| Sentry | Error tracking (Django + Flutter) | `pip install sentry-sdk` |
| Prometheus + Grafana | Metrics & dashboards | `django-prometheus` middleware |
| AWS CloudWatch | Server logs & alerts | Log groups per service |
| PagerDuty | On-call incident management | Integrate with Grafana alerts |
| Datadog APM | Request tracing | `ddtrace-run gunicorn` |

### 12.2 Scaling Checklist
- [ ] Add read replicas to PostgreSQL
- [ ] Enable connection pooling (PgBouncer)
- [ ] Cache frequently read data in Redis
- [ ] Use CDN (CloudFront) for static assets
- [ ] Implement database query optimization
- [ ] Horizontal scaling with AWS ECS / Kubernetes
- [ ] Async task offloading via Celery
- [ ] Database sharding for multi-tenant at scale
- [ ] Auto-scaling policies based on CPU/memory
- [ ] Load balancer health checks & blue/green deploy

### 12.3 Revenue & Monetization Model

| Tier | Target | Price/Month | Features |
|---|---|---|---|
| Starter | Small gym (<50 members) | $49 | 1 location, basic reporting |
| Growth | Mid gym (50-200 members) | $149 | 3 locations, analytics, SMS |
| Pro | Large gym (200-500 members) | $299 | Unlimited, white-label, API |
| Enterprise | Franchise / Chain | Custom | Dedicated infra, SLA, support |

---

## Quick Reference & Commands

### Backend Commands
```bash
# Start Django dev server
python manage.py runserver 0.0.0.0:8000

# Run tests with coverage
coverage run manage.py test && coverage report

# Create new Django app
python manage.py startapp app_name

# Stripe CLI (listen to webhooks locally)
stripe listen --forward-to localhost:8000/api/payments/webhook/

# Celery worker + beat
celery -A config worker -l info
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

### Flutter Commands
```bash
flutter run                 # Run on connected device
flutter build apk --release # Build Android APK
flutter build ios --release # Build iOS (requires Mac + Xcode)
flutter test                # Run all widget tests
flutter pub get             # Install dependencies
flutter analyze             # Static analysis
dart fix --apply            # Auto-fix lint issues
```

### Docker Commands
```bash
docker-compose up -d                              # Start all services
docker-compose logs -f backend                    # Follow backend logs
docker-compose exec backend python manage.py shell # Django shell
docker-compose down -v                            # Stop and remove volumes
```

---

*You now have a complete blueprint to build GymSaaS from scratch. Follow each section sequentially, write tests alongside features, and deploy incrementally.*