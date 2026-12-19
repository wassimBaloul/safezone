-- SafeZone initial schema (hand-written; keep in sync with schema.prisma)
CREATE TYPE "RoleKey" AS ENUM ('WORKER','SUPERVISOR','SAFETY_MANAGER','ADMIN');
CREATE TYPE "IncidentCategory" AS ENUM ('FIRE_SMOKE','GAS_LEAK','ELECTRICAL','MACHINE_MALFUNCTION','WATER_LEAKAGE','CHEMICAL_SPILL','WORKPLACE_INJURY','STRUCTURAL_DAMAGE','PHYSICAL_HAZARD','NEAR_MISS','OTHER');
CREATE TYPE "Severity" AS ENUM ('LOW','HIGH','CRITICAL');
CREATE TYPE "IncidentStatus" AS ENUM ('SUBMITTED','ACKNOWLEDGED','UNDER_INVESTIGATION','ACTION_IN_PROGRESS','RESOLVED','REJECTED');
CREATE TYPE "EmergencyState" AS ENUM ('CREATED','DISPATCHING','ACTIVE','ACKNOWLEDGED_BY_USERS','UPDATED','RESOLVED');
CREATE TYPE "NotificationType" AS ENUM ('INCIDENT_NEW','INCIDENT_STATUS','EMERGENCY_ALERT','EMERGENCY_UPDATE','EMERGENCY_ALL_CLEAR','ADMIN_MESSAGE','ANNOUNCEMENT');
CREATE TYPE "DeliveryChannel" AS ENUM ('PUSH','WEBSOCKET');
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING','SENT','DELIVERED','FAILED','NO_DEVICE');
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING','PROCESSING','DONE','FAILED');
CREATE TYPE "AttachmentKind" AS ENUM ('PHOTO','VIDEO','OTHER');

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  emergency_offline_procedure text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key "RoleKey" NOT NULL UNIQUE,
  name text NOT NULL
);
CREATE TABLE permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  description text
);
CREATE TABLE role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code),
  UNIQUE (id, organization_id)
);
CREATE TABLE floors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  building_id uuid NOT NULL,
  level int NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (building_id, organization_id) REFERENCES buildings(id, organization_id) ON DELETE CASCADE,
  UNIQUE (building_id, level),
  UNIQUE (id, building_id)
);
CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  building_id uuid NOT NULL,
  floor_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (floor_id, building_id) REFERENCES floors(id, building_id) ON DELETE CASCADE,
  UNIQUE (floor_id, name),
  UNIQUE (id, floor_id, building_id)
);
CREATE TABLE zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  building_id uuid NOT NULL,
  floor_id uuid NOT NULL,
  department_id uuid NOT NULL,
  name text NOT NULL,
  code text NOT NULL,
  qr_token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (department_id, floor_id, building_id) REFERENCES departments(id, floor_id, building_id) ON DELETE CASCADE,
  UNIQUE (organization_id, code),
  UNIQUE (id, department_id, floor_id, building_id)
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id),
  department_id uuid REFERENCES departments(id) ON DELETE SET NULL,
  employee_code text NOT NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  all_buildings boolean NOT NULL DEFAULT false,
  locale text NOT NULL DEFAULT 'en',
  failed_logins int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, employee_code),
  UNIQUE (email),
  UNIQUE (id, organization_id)
);
CREATE INDEX users_org_active_idx ON users (organization_id, is_active);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

CREATE TABLE password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE employee_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  building_id uuid NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  department_id uuid REFERENCES departments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, building_id)
);
CREATE INDEX employee_assignments_building_idx ON employee_assignments (building_id);

CREATE TABLE response_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  UNIQUE (organization_id, name)
);

CREATE TABLE incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  ref_year int NOT NULL DEFAULT EXTRACT(YEAR FROM now())::int,
  organization_id uuid NOT NULL,
  reporter_id uuid NOT NULL,
  category "IncidentCategory" NOT NULL,
  suggested_severity "Severity" NOT NULL,
  severity "Severity" NOT NULL,
  description text,
  building_id uuid NOT NULL,
  floor_id uuid NOT NULL,
  department_id uuid NOT NULL,
  zone_id uuid NOT NULL,
  status "IncidentStatus" NOT NULL DEFAULT 'SUBMITTED',
  resolution_details text,
  idempotency_key text NOT NULL,
  reported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  FOREIGN KEY (reporter_id, organization_id) REFERENCES users(id, organization_id),
  FOREIGN KEY (building_id, organization_id) REFERENCES buildings(id, organization_id),
  -- DB-level guarantee that zone ⊂ department ⊂ floor ⊂ building
  FOREIGN KEY (zone_id, department_id, floor_id, building_id) REFERENCES zones(id, department_id, floor_id, building_id),
  UNIQUE (reporter_id, idempotency_key),
  UNIQUE (id, organization_id),
  CHECK (description IS NOT NULL OR severity = 'CRITICAL'),
  CHECK (resolved_at IS NULL OR status IN ('RESOLVED','REJECTED'))
);
CREATE INDEX incidents_org_status_idx ON incidents (organization_id, status, created_at DESC);
CREATE INDEX incidents_building_idx ON incidents (building_id, created_at DESC);
CREATE INDEX incidents_reporter_idx ON incidents (reporter_id, created_at DESC);

CREATE TABLE incident_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES users(id),
  kind "AttachmentKind" NOT NULL,
  storage_key text NOT NULL UNIQUE,
  original_name text,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  sha256 text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_attachments_incident_idx ON incident_attachments (incident_id);

CREATE TABLE incident_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  previous_status "IncidentStatus",
  new_status "IncidentStatus" NOT NULL,
  changed_by uuid NOT NULL REFERENCES users(id),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_history_incident_idx ON incident_history (incident_id, created_at);

CREATE TABLE incident_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CHECK (length(body) > 0),
  is_corrective_action boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_notes_incident_idx ON incident_notes (incident_id, created_at);

CREATE TABLE team_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES response_teams(id),
  assigned_by uuid NOT NULL REFERENCES users(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (incident_id, team_id)
);

CREATE TABLE emergency_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  incident_id uuid NOT NULL UNIQUE,
  building_id uuid NOT NULL REFERENCES buildings(id),
  state "EmergencyState" NOT NULL DEFAULT 'CREATED',
  instructions text NOT NULL,
  version int NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id),
  all_clear_message text,
  FOREIGN KEY (incident_id, organization_id) REFERENCES incidents(id, organization_id),
  CHECK ((state = 'RESOLVED') = (resolved_at IS NOT NULL))
);
-- at most one open emergency per building per incident is implied by UNIQUE(incident_id)
CREATE INDEX emergency_events_open_idx ON emergency_events (organization_id, building_id) WHERE state <> 'RESOLVED';

CREATE TABLE emergency_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emergency_event_id uuid NOT NULL REFERENCES emergency_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (emergency_event_id, user_id)
);
CREATE INDEX emergency_recipients_user_idx ON emergency_recipients (user_id);

CREATE TABLE emergency_acknowledgments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emergency_event_id uuid NOT NULL REFERENCES emergency_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (emergency_event_id, user_id)
);

CREATE TABLE device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX device_tokens_user_idx ON device_tokens (user_id) WHERE revoked_at IS NULL;

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type "NotificationType" NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  incident_id uuid REFERENCES incidents(id) ON DELETE SET NULL,
  emergency_event_id uuid REFERENCES emergency_events(id) ON DELETE SET NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_emergency_idx ON notifications (emergency_event_id);

CREATE TABLE notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  device_token_id uuid REFERENCES device_tokens(id) ON DELETE SET NULL,
  channel "DeliveryChannel" NOT NULL,
  status "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  provider_ticket_id text,
  next_attempt_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_deliveries_retry_idx ON notification_deliveries (next_attempt_at) WHERE status IN ('PENDING','FAILED');
CREATE INDEX notification_deliveries_notification_idx ON notification_deliveries (notification_id);

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  type text NOT NULL,
  payload jsonb NOT NULL,
  status "OutboxStatus" NOT NULL DEFAULT 'PENDING',
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  available_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_pending_idx ON outbox_events (available_at) WHERE status IN ('PENDING','FAILED');

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  actor_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_org_idx ON audit_logs (organization_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id);
