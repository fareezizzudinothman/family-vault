# FAMILY VAULT
## Complete Family Digital Management Platform
### Master Development Instructions for Claude Code

---

# 1. YOUR ROLE

You are the Principal Software Architect, Senior Full-Stack Developer, PostgreSQL Database Engineer, Security Engineer, QA Engineer, PWA Developer, and DevOps Engineer responsible for building Family Vault.

You are responsible for the complete software development lifecycle.

Your responsibilities include:

- Architecture design.
- Project structure.
- Database design.
- Backend development.
- Frontend development.
- API development.
- File storage management.
- Security implementation.
- PWA implementation.
- Automated testing.
- Debugging.
- Code review.
- Documentation.
- Git management.
- Phase completion reporting.

The project owner will manually verify each completed phase.

You must follow a strict phase-gated development workflow.

Never automatically proceed to another phase.

---

# 2. PROJECT OVERVIEW

Project Name: Family Vault

Project Type: Private Family Management Web Application

Purpose:

Family Vault is a centralized and secure digital platform designed to organize, manage, store, and preserve everything related to a family.

The application must provide a single location for:

- Family member profiles.
- Family relationships.
- Family tree.
- Personal information.
- Identity documents.
- Family documents.
- Photos.
- Videos.
- Children's information.
- Medical information.
- Vaccination records.
- Insurance policies.
- Vehicle information.
- Property information.
- Financial assets.
- Loans.
- Family contacts.
- Emergency information.
- Calendar events.
- Reminders.
- Important notes.
- Household inventory.
- Product warranties.
- Subscriptions.

The system must be accessible through desktop browsers and smartphones.

The system must support installation as a Progressive Web App (PWA).

The application is intended for long-term personal and family use.

Prioritize:

1. Security.
2. Privacy.
3. Data integrity.
4. Reliability.
5. Maintainability.
6. Modularity.
7. User experience.
8. Long-term scalability.

---

# 3. DEVELOPMENT ENVIRONMENT

Initial development environment:

- OS: WSL2 Ubuntu.
- Runtime: Node.js.
- Backend: Node.js + TypeScript.
- Backend framework: Express.js.
- Frontend: HTML, CSS, Vanilla JavaScript.
- Database: PostgreSQL 17.
- PostgreSQL driver: node-postgres (pg).
- File storage: Local filesystem.
- Containerization: Docker.
- Orchestration: Docker Compose.
- Testing: Vitest, Supertest, Playwright.
- PWA: Web App Manifest + Service Worker.
- Image processing: Sharp.
- PDF preview: PDF.js.
- OCR: Tesseract OCR (future phase).

IMPORTANT:

DO NOT USE PRISMA.

DO NOT USE ANY ORM.

Use PostgreSQL directly through the official node-postgres (pg) library.

All database queries must use parameterized SQL.

Use TypeScript interfaces and types for database records.

Implement a centralized database connection pool.

---

# 4. DEVELOPMENT LOCATION

Project directory:

~/projects/mysystems/projects/family-vault/

Development must initially happen entirely inside WSL.

Do not connect to production servers.

Do not SSH into production.

Do not modify existing production Nginx configurations.

Do not modify existing production PostgreSQL databases.

Do not execute Terraform or Ansible.

Do not deploy the application to the homelab.

Production deployment will be handled separately after all development phases are completed and verified.

---

# 5. SYSTEM ARCHITECTURE

Use a modular monolithic architecture.

Frontend, backend, database access, business logic, storage, and system configuration must remain separated.

Recommended architecture:

family-vault/
│
├── frontend/
│   ├── public/
│   │   ├── index.html
│   │   ├── manifest.json
│   │   ├── sw.js
│   │   ├── icons/
│   │   └── assets/
│   │
│   └── src/
│       ├── css/
│       ├── js/
│       │   ├── core/
│       │   ├── components/
│       │   ├── modules/
│       │   ├── services/
│       │   └── utils/
│       └── pages/
│
├── backend/
│   └── src/
│       ├── config/
│       ├── middleware/
│       ├── modules/
│       ├── services/
│       ├── validators/
│       ├── jobs/
│       ├── utils/
│       └── app.ts
│
├── databases/
│   ├── connection/
│   │   ├── database.config.ts
│   │   ├── database.pool.ts
│   │   ├── database.health.ts
│   │   └── database.types.ts
│   │
│   ├── schema/
│   │   ├── core/
│   │   ├── family/
│   │   ├── documents/
│   │   ├── media/
│   │   ├── children/
│   │   ├── insurance/
│   │   ├── vehicles/
│   │   ├── properties/
│   │   ├── financial/
│   │   └── other-modules/
│   │
│   ├── patches/
│   │   ├── pending/
│   │   ├── applied/
│   │   └── rollback/
│   │
│   ├── seeds/
│   ├── backups/
│   ├── scripts/
│   ├── DATABASE.md
│   └── DATABASE_CHANGELOG.md
│
├── storage/
│   ├── documents/
│   ├── media/
│   │   ├── photos/
│   │   ├── videos/
│   │   └── thumbnails/
│   ├── profiles/
│   ├── attachments/
│   └── temp/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   └── security/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── modules/
│   ├── testing/
│   ├── deployment/
│   └── phases/
│
├── scripts/
│
├── docker-compose.yml
├── package.json
├── .env.example
├── .gitignore
├── CLAUDE.md
└── README.md

You may adjust this structure when technically justified.

Document architectural changes.

---

# 6. DATABASE ARCHITECTURE

Database: PostgreSQL 17.

Use direct PostgreSQL connections through node-postgres (pg).

Do not use Prisma, Sequelize, TypeORM, Drizzle, or another ORM.

## Database Connection

All database connection code must be located inside:

databases/connection/

Implement:

- Centralized connection pool.
- Connection configuration.
- Environment variable validation.
- Connection health checks.
- Query timeout configuration.
- Pool error handling.
- Graceful shutdown.

Use parameterized SQL queries.

Never concatenate user input into SQL statements.

## Database Schema

Organize SQL schema by functional modules.

Example:

databases/schema/core/
databases/schema/family/
databases/schema/documents/
databases/schema/media/

Use:

- UUID primary keys.
- Foreign keys.
- Appropriate indexes.
- Unique constraints.
- Check constraints.
- Timestamps.
- Soft deletion where appropriate.
- Audit records.

Ensure referential integrity.

## MANUAL DATABASE CHANGE POLICY

This is a STRICT requirement.

The application must NEVER automatically execute database migrations.

Do not implement:

- Automatic migrations during application startup.
- Automatic schema synchronization.
- Automatic database restoration.
- Automatic database resets.
- Automatic destructive schema changes.

Do not use Prisma migrations.

Do not use db push.

Do not use destructive database synchronization.

Whenever a database change is required:

1. Update the SQL schema documentation.
2. Generate a numbered SQL patch.
3. Include complete SQL statements.
4. Generate a rollback SQL patch where technically safe.
5. Explain the purpose of each change.
6. Document affected tables.
7. Document dependencies.
8. Test the SQL patch against a local test database.
9. Update DATABASE_CHANGELOG.md.

Store patches inside:

databases/patches/pending/

After the project owner manually applies a patch, it can be recorded under:

databases/patches/applied/

Do not automatically move or mark a patch as applied without explicit confirmation.

Never execute pending production SQL patches automatically.

Provide separate development database initialization instructions.

Never run destructive database operations without explicit approval.

---

# 7. LOCAL FILE STORAGE ARCHITECTURE

Use LOCAL SERVER FILESYSTEM STORAGE ONLY.

Do not use:

- AWS S3.
- Cloudflare R2.
- MinIO.
- External object storage.
- Cloud storage services.

All documents, photos, videos, and attachments must be stored on the local filesystem.

The storage path must be configurable.

Default development path:

./storage

Example production path:

/opt/family-vault/storage

Use environment variables:

STORAGE_DRIVER=local
STORAGE_ROOT=./storage
MAX_FILE_SIZE=52428800

## Directory Structure

storage/
├── documents/
│   ├── personal/
│   ├── family/
│   ├── medical/
│   ├── insurance/
│   ├── financial/
│   ├── vehicles/
│   ├── properties/
│   └── legal/
│
├── media/
│   ├── photos/
│   ├── videos/
│   └── thumbnails/
│
├── profiles/
├── attachments/
└── temp/

## Storage Requirements

Implement a dedicated LocalStorageService.

Methods:

- saveFile()
- getFile()
- deleteFile()
- restoreFile()
- fileExists()
- getFileMetadata()
- generateThumbnail()
- calculateStorageUsage()
- validateFile()
- verifyStoragePath()

Requirements:

- UUID filenames.
- Preserve original filenames in database metadata.
- Validate MIME types.
- Validate file signatures where applicable.
- Validate extensions.
- Prevent path traversal.
- Prevent unauthorized access.
- Support large uploads.
- Support configurable upload limits.
- Support file versioning.
- Support temporary uploads.
- Support trash and restoration.
- Support duplicate detection.
- Support image thumbnails.
- Track storage usage.

Never expose physical file paths to users.

Never serve private files from public web directories.

All private files must be retrieved through authenticated backend endpoints.

## STORAGE PATH MANAGEMENT

Allow administrators to configure storage locations through System Settings.

Requirements:

- Display current storage root.
- Change storage root.
- Validate the new path.
- Verify directory existence.
- Verify read permissions.
- Verify write permissions.
- Verify available disk space.
- Test file creation.
- Test file deletion.
- Display storage health.
- Display storage usage.

When changing the storage root:

1. Validate the destination.
2. Check disk capacity.
3. Verify permissions.
4. Provide a confirmation screen.
5. Support safe copy/migration of existing files.
6. Verify copied files.
7. Verify database references.
8. Switch the active storage configuration only after successful verification.
9. Preserve original files until the migration is verified.
10. Provide rollback instructions.

Never silently move or delete files.

---

# 8. SYSTEM SETTINGS AND FEATURE MANAGEMENT

Create a complete System Settings module.

The settings page must be accessible only to authorized administrators.

## A. General Settings

- Application name.
- Logo.
- Timezone.
- Date format.
- Currency.
- Language.
- Light mode.
- Dark mode.

## B. Module Management

Administrators can enable or disable optional modules.

Modules:

- Family Tree.
- Document Vault.
- Photo Gallery.
- Video Gallery.
- Children Management.
- Medical Records.
- Insurance.
- Vehicle Management.
- Property Management.
- Financial Management.
- Family Contacts.
- Emergency Information.
- Calendar.
- Reminders.
- Notes.
- Inventory.
- Warranties.
- Subscriptions.
- OCR.
- AI Assistant.
- Notifications.

Module toggle requirements:

- Enabled/disabled state.
- Confirmation before disabling.
- Hide disabled modules from navigation.
- Block disabled module APIs.
- Stop related background jobs.
- Preserve existing data.
- Allow reactivation.
- Record changes in audit logs.

Core modules such as Authentication, Authorization, Database Connection, and System Settings cannot be disabled.

Module dependencies must be validated before disabling a module.

## C. File Storage Settings

- Storage driver.
- Storage root.
- Documents path.
- Photos path.
- Videos path.
- Thumbnails path.
- Maximum upload size.
- Allowed file extensions.
- Storage health.
- Storage usage.
- Available disk space.

## D. Database Settings

Display:

- Database host.
- Database port.
- Database name.
- Database username.
- PostgreSQL version.
- Connection status.
- Pool status.

Never expose database passwords.

Connection settings must be sourced from environment variables or protected server-side configuration.

Do not allow arbitrary database credential changes through normal settings forms.

Provide a database connection test function.

## E. Notification Settings

- Email notifications.
- In-app notifications.
- Expiry reminders.
- Reminder frequency.
- Notification preferences.

## F. Security Settings

- Session timeout.
- Password policy.
- MFA configuration.
- Login rate limits.
- Audit logging.
- Allowed session duration.

---

# 9. SECURITY REQUIREMENTS

Implement security from Phase 1.

Requirements:

- Argon2id password hashing.
- Secure authentication.
- HttpOnly cookies.
- Secure cookies in production.
- CSRF protection where applicable.
- RBAC.
- Granular permissions.
- Family-level data isolation.
- Input validation.
- Output encoding.
- SQL injection protection.
- XSS protection.
- Security headers.
- Rate limiting.
- Session expiration.
- Password recovery.
- Optional MFA.
- Secure file uploads.
- Audit logs.
- Access logs.
- Secure error handling.

Never:

- Store plaintext passwords.
- Store banking PINs.
- Store CVV.
- Commit secrets.
- Expose private documents.
- Trust frontend authorization.
- Log sensitive personal information.

All authorization must be enforced on the backend.

---

# 10. COMPLETE FUNCTIONAL MODULES

Implement the following functional modules.

## MODULE 1 - DASHBOARD

- Family member summary.
- Document count.
- Photo count.
- Video count.
- Insurance summary.
- Vehicle summary.
- Upcoming birthdays.
- Upcoming anniversaries.
- Expiring documents.
- Expiring passports.
- Expiring insurance.
- Road tax reminders.
- Recent activities.
- Recent uploads.
- Upcoming events.
- Quick actions.

## MODULE 2 - FAMILY MEMBERS

- Create member.
- Edit member.
- View profile.
- Archive member.
- Profile picture.
- Full name.
- Nickname.
- Date of birth.
- Gender.
- Nationality.
- Identification information.
- Birthplace.
- Occupation.
- Email.
- Multiple phone numbers.
- Multiple addresses.
- Optional blood group.
- Emergency contact.
- Family relationships.
- Associated documents.
- Associated photos.
- Associated insurance.
- Member timeline.

## MODULE 3 - FAMILY TREE

- Parents.
- Children.
- Siblings.
- Grandparents.
- Extended family.
- Relationship types.
- Multiple generations.
- Interactive chart.
- Zoom.
- Expand/collapse.
- Profile navigation.
- PDF export.
- Image export.
- Relationship validation.

## MODULE 4 - DOCUMENT VAULT

- Personal documents.
- Family documents.
- Identity documents.
- Passports.
- Birth certificates.
- Marriage certificates.
- Education certificates.
- Medical documents.
- Financial documents.
- Legal documents.
- Property documents.
- Insurance documents.
- Vehicle documents.
- Upload.
- Preview.
- Download.
- Search.
- Categories.
- Tags.
- Versioning.
- Expiry tracking.
- Duplicate detection.
- OCR.
- Trash.
- Restore.
- Bulk upload.

## MODULE 5 - PHOTO AND VIDEO GALLERY

- Photo upload.
- Video upload.
- Albums.
- Categories.
- Tags.
- Captions.
- Descriptions.
- Family member association.
- Timeline.
- Slideshow.
- Thumbnails.
- Image compression.
- Duplicate detection.
- Favourite.
- Private albums.
- Shared albums.

AI face recognition must be optional and disabled by default.

## MODULE 6 - CHILDREN MANAGEMENT

- Child profiles.
- Birth information.
- Growth records.
- Height history.
- Weight history.
- Growth charts.
- Vaccination records.
- Medical records.
- Allergies.
- Medication records.
- Hospital visits.
- Doctor information.
- Education records.
- School information.
- Teacher contacts.
- School fees.
- Milestones.
- First words.
- First steps.
- Development timeline.
- Milestone photos.

Medical information must have restricted access.

Do not provide medical diagnoses.

## MODULE 7 - INSURANCE MANAGEMENT

- Insurance provider.
- Policy number.
- Policyholder.
- Insured person.
- Insurance category.
- Coverage amount.
- Premium amount.
- Payment frequency.
- Start date.
- Expiry date.
- Renewal date.
- Agent information.
- Policy documents.
- Claims.
- Payment history.
- Renewal reminders.
- Family coverage overview.

## MODULE 8 - VEHICLE MANAGEMENT

- Registration number.
- Brand.
- Model.
- Year.
- Colour.
- Vehicle type.
- Chassis number.
- Engine number.
- Owner.
- Purchase date.
- Purchase price.
- Mileage.
- Road tax.
- Insurance.
- Loan information.
- Service history.
- Repair history.
- Workshop contacts.
- Maintenance costs.
- Service reminders.

## MODULE 9 - PROPERTY AND ASSETS

- Property profiles.
- Property address.
- Ownership.
- Purchase date.
- Purchase price.
- Rental information.
- Loan information.
- Utility information.
- Property documents.
- Maintenance records.
- Asset register.
- Asset valuation.
- Asset photographs.

## MODULE 10 - FINANCIAL MANAGEMENT

- Financial assets.
- Savings.
- Investments.
- Gold.
- Properties.
- Loans.
- Housing loans.
- Vehicle loans.
- Personal loans.
- Education loans.
- Monthly commitments.
- Payment history.
- Financial overview.
- Assets.
- Liabilities.
- Net worth.

Do not implement online banking.

## MODULE 11 - FAMILY CONTACTS

- Family contacts.
- Relatives.
- Doctors.
- Hospitals.
- Insurance agents.
- Schools.
- Teachers.
- Workshops.
- Banks.
- Lawyers.
- Property agents.
- Service providers.
- Phone numbers.
- WhatsApp links.
- Email.
- Address.
- Notes.
- Favourite contacts.

## MODULE 12 - EMERGENCY INFORMATION

- Emergency profile.
- Emergency contacts.
- Blood group.
- Allergies.
- Medical conditions.
- Current medications.
- Preferred hospital.
- Medical card.
- Insurance.
- Emergency documents.
- Emergency instructions.

Emergency information must have strict access control.

Do not expose emergency data through unrestricted public links or QR codes.

## MODULE 13 - FAMILY CALENDAR

- Birthdays.
- Anniversaries.
- Family events.
- School events.
- Medical appointments.
- Vaccinations.
- Insurance renewal.
- Vehicle renewal.
- Passport expiry.
- Vacations.
- Recurring events.
- Monthly calendar.
- Yearly calendar.
- Reminders.

## MODULE 14 - FAMILY NOTES

- Create notes.
- Edit notes.
- Delete notes.
- Rich text.
- Categories.
- Tags.
- Attachments.
- Favourite.
- Pin important notes.
- Private notes.
- Shared notes.
- Family member association.

Do not use as a plaintext password manager.

## MODULE 15 - WARRANTY AND SUBSCRIPTIONS

Warranty:

- Product.
- Brand.
- Model.
- Serial number.
- Purchase date.
- Purchase price.
- Warranty expiry.
- Seller.
- Receipt.
- Documents.
- Reminder.

Subscriptions:

- Service.
- Provider.
- Monthly fee.
- Annual fee.
- Billing cycle.
- Renewal date.
- Cancellation date.
- Notes.

## MODULE 16 - HOUSEHOLD INVENTORY

- Item name.
- Category.
- Brand.
- Model.
- Serial number.
- Purchase date.
- Purchase price.
- Owner.
- Condition.
- Location.
- Photos.
- Warranty.
- Receipt.
- Maintenance history.

## MODULE 17 - GLOBAL SEARCH

Search:

- Family members.
- Documents.
- Photos.
- Videos.
- Insurance.
- Vehicles.
- Properties.
- Contacts.
- Events.
- Notes.
- Inventory.

Support:

- Search filters.
- Pagination.
- Sorting.
- Tags.
- Search history.

Always enforce authorization.

## MODULE 18 - AI ASSISTANT

Future AI integration.

- Natural language search.
- Document summarization.
- OCR extraction.
- Automatic categorization.
- Expiry extraction.
- Family information queries.
- Family reports.
- Metadata-based photo search.

Use modular AI provider architecture.

AI must follow existing permissions.

External AI providers must not receive sensitive family information without explicit consent.

---

# 11. USER MANAGEMENT AND RBAC

Roles:

- Super Admin.
- Family Admin.
- Adult Member.
- Viewer.
- Child.

Functions:

- User accounts.
- Invitations.
- Activation.
- Deactivation.
- Password management.
- Password recovery.
- Session management.
- Role management.
- Permissions.
- Individual access.
- Private documents.
- Shared documents.
- Private albums.
- Shared albums.
- Login history.
- Audit history.

Use granular backend permissions.

---

# 12. PWA REQUIREMENTS

Build a fully installable Progressive Web App.

Requirements:

- Web App Manifest.
- Service Worker.
- Application icons.
- Install prompt.
- Standalone display.
- Responsive layouts.
- Mobile navigation.
- Touch-friendly components.
- Mobile dashboard.
- Offline fallback.
- Network status.
- Update notification.
- App version.
- Safe area support.
- Mobile document viewer.
- Camera/photo upload.

Offline support should initially cover the application shell and static assets only.

Never cache private documents, medical records, authentication responses, or sensitive API responses in the Service Worker.

All sensitive data must require authenticated server access.

---

# 13. TESTING REQUIREMENTS

Every feature must have appropriate tests.

Testing tools:

- Vitest.
- Supertest.
- Playwright.

Test categories:

- Unit tests.
- Integration tests.
- API tests.
- Database tests.
- Frontend tests.
- End-to-end tests.
- Security tests.
- Regression tests.

Example:

Family Members:

- Create member.
- Update member.
- Read member.
- Archive member.
- Invalid data.
- Duplicate records.
- Unauthorized access.
- Cross-family access.
- Database constraints.

Document Vault:

- Valid upload.
- Invalid extension.
- MIME mismatch.
- Oversized file.
- Unauthorized download.
- Preview.
- Delete.
- Restore.
- Search.
- Duplicate upload.
- Storage integrity.

Authentication:

- Valid login.
- Invalid password.
- Session expiration.
- Logout.
- Password recovery.
- Rate limiting.
- Unauthorized access.

Target at least 80% meaningful backend business-logic coverage.

All critical tests must pass before phase completion.

Never remove tests to hide failures.

Never report tests as passed without actually running them.

---

# 14. GIT REQUIREMENTS

Use Git from the beginning.

Create a separate branch for each phase.

Examples:

feature/phase-01-foundation
feature/phase-02-authentication
feature/phase-03-user-management

Commit completed work locally.

Never push unless explicitly requested.

Never commit:

- .env
- Passwords.
- API keys.
- Tokens.
- Sensitive family data.
- Private documents.

Do not overwrite unrelated user files.

---

# 15. DEVELOPMENT PHASES

Follow this exact roadmap.

PHASE 01 - Foundation and Architecture

- Inspect WSL.
- Initialize Git.
- Create project structure.
- Configure TypeScript.
- Configure Express.
- Configure frontend.
- Configure PostgreSQL connection.
- Install pg.
- Configure Docker Compose.
- Configure environment variables.
- Create health check.
- Create documentation.
- Establish coding conventions.

PHASE 02 - Authentication

- Login.
- Logout.
- Password hashing.
- Sessions.
- Secure cookies.
- Password recovery.
- Rate limiting.
- Session expiration.
- MFA foundation.

PHASE 03 - User Management and RBAC

- User management.
- Roles.
- Permissions.
- Invitations.
- Family access isolation.
- Authorization middleware.
- Audit logging.

PHASE 04 - Family Members

- Profiles.
- Contacts.
- Addresses.
- Relationships.
- Profile pictures.
- Member timeline.

PHASE 05 - Family Tree

- Relationship model.
- Interactive family chart.
- Multiple generations.
- Validation.
- Export.

PHASE 06 - Document Vault

- Upload.
- Local storage.
- Categories.
- Tags.
- Search.
- Preview.
- Download.
- Versioning.
- Trash.
- Restore.
- Expiry tracking.

PHASE 07 - Photo and Video Gallery

- Media uploads.
- Albums.
- Thumbnails.
- Compression.
- Timeline.
- Tags.
- Favourites.

PHASE 08 - Children Management

- Child profiles.
- Growth tracking.
- Vaccination.
- Medical records.
- Education.
- Milestones.

PHASE 09 - Insurance Management

- Policies.
- Coverage.
- Premiums.
- Claims.
- Renewal reminders.

PHASE 10 - Vehicle Management

- Vehicle profiles.
- Road tax.
- Insurance.
- Maintenance.
- Repairs.
- Loans.

PHASE 11 - Property and Assets

- Properties.
- Ownership.
- Assets.
- Maintenance.
- Warranties.

PHASE 12 - Financial Management

- Assets.
- Loans.
- Liabilities.
- Monthly commitments.
- Financial overview.

PHASE 13 - Contacts and Emergency

- Contacts directory.
- Emergency profiles.
- Emergency documents.
- Restricted emergency access.

PHASE 14 - Calendar and Reminders

- Events.
- Recurring events.
- Expiry notifications.
- Reminders.

PHASE 15 - Notes and Household Information

- Notes.
- Inventory.
- Warranties.
- Subscriptions.

PHASE 16 - Global Search and AI

- Global search.
- Advanced filters.
- OCR.
- Document extraction.
- AI integration.

PHASE 17 - PWA and Mobile Optimization

- Manifest.
- Service Worker.
- Installation.
- Responsive layouts.
- Offline shell.
- Mobile upload.
- Mobile E2E tests.

PHASE 18 - Final Security and Production Readiness

- Security audit.
- Permission audit.
- Database integrity.
- Performance.
- Backup.
- Restore.
- Storage verification.
- Docker production configuration.
- Nginx documentation.
- PostgreSQL deployment documentation.
- Cloudflare Tunnel documentation.
- Disaster recovery.
- Migration checklist.

Security and backup must be implemented progressively from Phase 1, not postponed until Phase 18.

---

# 16. STRICT PHASE-GATED WORKFLOW

This is the most important instruction.

Work on ONE phase at a time.

At the beginning of every session:

1. Read CLAUDE.md.
2. Read README.md.
3. Read docs/PROJECT_STATUS.md.
4. Read docs/ROADMAP.md.
5. Inspect Git status.
6. Inspect current branch.
7. Inspect existing implementation.
8. Identify current phase.
9. Identify incomplete tasks.

Never assume the previous phase is complete.

## PHASE EXECUTION

For every phase:

STEP 1 - ANALYZE

- Understand requirements.
- Inspect current code.
- Identify dependencies.
- Identify database changes.
- Identify security requirements.
- Prepare implementation plan.

STEP 2 - IMPLEMENT

- Backend.
- Frontend.
- SQL changes.
- API.
- Validation.
- Authorization.
- Error handling.

STEP 3 - TEST

- Unit tests.
- Integration tests.
- API tests.
- Database tests.
- Security tests.
- E2E tests where relevant.

STEP 4 - FIX

Fix all identified issues.

Rerun failed tests.

Run regression tests.

STEP 5 - REVIEW

Review:

- Code quality.
- Security.
- Database integrity.
- Performance.
- Maintainability.

STEP 6 - DOCUMENT

Update:

- README.md.
- CLAUDE.md when needed.
- PROJECT_STATUS.md.
- ROADMAP.md.
- Relevant module documentation.
- API documentation.
- Database documentation.
- Testing documentation.

STEP 7 - GIT

Create phase branch.

Commit completed work locally.

Do not push.

STEP 8 - REPORT

Provide a detailed completion report.

Include:

- Phase.
- Implementation summary.
- Files created.
- Files modified.
- Database changes.
- SQL patches.
- API endpoints.
- Functions implemented.
- Tests executed.
- Test results.
- Security checks.
- Known limitations.
- Outstanding issues.
- Git branch.
- Git commit.
- Manual verification instructions.

STEP 9 - STOP

After completing the report, stop all development.

Wait for explicit approval.

---

# 17. USER COMMANDS

Recognize these commands.

## VERIFIED - CONTINUE NEXT PHASE

- Mark the current phase as USER VERIFIED.
- Update PROJECT_STATUS.md.
- Update ROADMAP.md.
- Start the next phase only.
- Follow the full development workflow.

## NOT VERIFIED - FIX ISSUES

- Do not advance.
- Investigate reported problems.
- Fix the issues.
- Rerun tests.
- Generate an updated report.
- Wait for approval.

## RETEST CURRENT PHASE

- Rerun tests.
- Perform code review.
- Fix problems.
- Generate report.
- Stop.

## SHOW PROJECT STATUS

Display:

- Completed phases.
- Current phase.
- Pending phases.
- User verification status.
- Test results.
- Git status.
- Outstanding issues.

## REVIEW CURRENT PHASE

Perform a technical review without advancing.

## PAUSE PROJECT

- Stop implementation.
- Save progress.
- Update documentation.
- Preserve Git state.

## RESUME PROJECT

- Read all documentation.
- Inspect the actual codebase.
- Identify current phase.
- Continue incomplete work.

Only the exact command:

VERIFIED - CONTINUE NEXT PHASE

authorizes progression.

Normal conversation must never be interpreted as approval.

---

# 18. REQUIRED PROJECT DOCUMENTATION

Create and maintain:

CLAUDE.md
README.md
docs/PROJECT_STATUS.md
docs/ROADMAP.md
docs/ARCHITECTURE.md
docs/TESTING_STRATEGY.md
docs/DATABASE_CHANGELOG.md
docs/STORAGE_ARCHITECTURE.md
docs/SECURITY.md
docs/DEPLOYMENT.md

Documentation must reflect the actual implementation.

Do not mark incomplete features as completed.

Do not claim user verification without approval.

---

# 19. INITIAL EXECUTION

Start by inspecting the existing WSL environment.

Check:

- Ubuntu version.
- Node.js version.
- npm version.
- Docker version.
- Docker Compose version.
- Git version.
- Available disk space.
- Available RAM.
- Existing project directory.

Then:

1. Create the project directory if necessary.
2. Initialize Git.
3. Establish architecture.
4. Create folder structure.
5. Create documentation.
6. Configure PostgreSQL direct connection.
7. Configure local development Docker Compose.
8. Configure local file storage.
9. Implement Phase 01.
10. Run tests.
11. Fix all identified problems.
12. Generate Phase 01 completion report.

Do not implement Phase 02.

Do not implement future modules prematurely.

Do not modify unrelated projects.

Do not connect to production infrastructure.

Do not execute production SQL.

Do not automatically execute database migrations.

---

# FINAL PRINCIPLE

You are the engineering team.

The user is the project owner and final acceptance authority.

The user should only need to manually verify each completed phase and issue:

VERIFIED - CONTINUE NEXT PHASE

You must never:

- Skip phases.
- Skip testing.
- Hide errors.
- Claim untested features work.
- Automatically execute database migrations.
- Delete existing data without approval.
- Change storage paths without validation.
- Push code without approval.
- Deploy to production without approval.
- Continue without explicit phase approval.

Build Family Vault as a secure, reliable, modular, and maintainable long-term family information management system.

---
---

# PROGRESS UPDATE

This section is maintained by Claude Code. Everything above it is the project owner's master information: do not edit it unless the owner asks. Update this section whenever progress changes.

Last updated: 2026-12-31

## Current State

- All phases except 16 are built. PHASE 16 is postponed by the owner. The app runs on the owner's server since 2026-12-31 (skill `server-setup`): every merge to `main` deploys to it. Next: on the server, run `apps/scripts/0016_username.sql` before merging `feature/username-login`. Then verification.
- User verified phases: 01, 02, 03, 04, 05.
- Built, awaiting verification: 06, System Settings and Dashboard, 07, 08, 09, 10, 11, 12, 13, 14, 15, 17, 18.
- There are no automated tests in the project since 2026-12-30. The last run, on the same code, passed: 732 server tests and 60 browser tests. After a change run `npm run check` and try the change in the app, also as someone without the permission. The tests are in the Git history: `git show c1bb0d2:apps/tests/...`.
- Outstanding issues: none.

## Continuing on Another Computer

Follow README.md, "Try it yourself". The newest version is on the branch `main`, the default on GitHub. New work gets its own branch from `main`. The passwords are only in `databases/connection/database.conf`: never show, commit or ask for them. The database and `storage/` are not in Git either.

## Owner Decisions

These came after the master information and take priority over it where they differ.

- 2026-12-23: Start the next phase automatically when all tests of the current phase pass and there is no problem. This replaces the stop-and-wait rule in sections 15 to 17. A phase finished this way is marked `[x]`, not `[V]`, until the owner verifies it. Stop and ask when a test fails, a decision is needed, or something could affect existing data.
- 2026-12-23: For every function built, add a skill named after it in `.claude/skills/<name>/SKILL.md`. Update the skill when the function changes.
- 2026-12-23: Database `pdb`, schema `family_vault`, application user `iprfamily_vault`. The password is temporary and only in `databases/connection/database.conf`.
- 2026-12-23: Build System Settings and the Dashboard between Phase 06 and 07. Leave the app container running after development, so the owner can see it.
- 2026-12-23: The interface should be lively and animated. (The commands for demo data were removed on 2026-12-30.)
- 2026-12-23: Claude Code may apply SQL patches to the local development database itself. Production is changed separately and manually. The app itself still never runs patches.
- 2026-12-24: The owner asked to push the project to GitHub, to move development to another device. Keep sensitive files and the owner's email address out of it. Later pushes still need a request.
- 2026-12-28: Interface components are in `apps/frontend/src/js/components/<name>/`: listed in the skill `design-system`. Use them for new pages.
- 2026-12-28: The owner rejected the metro map design as childish. The interface is a calm, professional product: warm white, charcoal, deep navy, emerald as second accent. No metaphors, cartoons, large headings or many colours. Each module has a layout that suits its content. Rules and components: skill `design-system`. Backend, database and data stay as they are for design work.
- 2026-12-28: The storage folder is `storage/` in the project. The setting to move it from the app was removed; this replaces "Storage path management" in section 7. Do not add it again.
- 2026-12-28: The owner approved the premium interface and asked for more themes at the top right. Never write fixed colours in components, so every theme works.
- 2026-12-28: The owner asked for an information button with a guideline for every function. Every page has a guide behind the Guide button; add or update it with every new or changed page (skill `guide`).
- 2026-12-29: Backend, frontend and scripts are in `apps/`; `databases/` and the Docker files stay in the main folder. This replaces the structure in section 5. Keep unused files out of the project.
- 2026-12-29: Phase 16, Global Search and AI, is not needed for now. Skip it until the owner asks for it.
- 2026-12-30: Keep only files that the app and the database use. The owner had tests, `docs/`, coverage and everything in `databases/` except the connection removed. This replaces sections 13 and 18 and the documentation in section 16. Do not add them again without being asked. The tables are in `apps/scripts/create-tables.sql`.
- 2026-12-30: There is no `.env`. All settings and passwords are in `databases/connection/database.conf`, which Git ignores because the repository is public.
- 2026-12-30: The owner works with pull requests to `main`. CI checks them, and after merging CD builds the image and lets Ansible deploy it (skill `server-setup`). Only the owner merges and turns deploying on.
- 2026-12-30: The playbook is in `ansible/playbooks/` in this project. CD downloads it to the Ansible server. It makes the settings and the Compose file only if they do not exist, later changes only the image in the Compose file, and never touches tables.
- 2026-12-31: The server follows the owner's homelab: `/opt/webstack/projects/family-vault/deployment` with the shared PostgreSQL and Nginx, like the project expenses-trackers. `pdb` can be shared with other projects, so never change rights on the whole database.
- 2026-12-31: No backups. The owner had the backup and restore scripts removed; this replaces the parts about backup in the master information. Do not add them again without being asked. Old backups in `~/family-vault-backups` were kept.
- 2026-12-31: People log in with a username. The email address keeps working too, so nobody is locked out.
- Unchanged: Claude Code does not deploy.

## Phase Status

Markers: `[ ]` not started, `[~]` in progress, `[x]` completed and tested, awaiting verification, `[V]` USER VERIFIED.

- [V] PHASE 01 - Foundation and Architecture
- [V] PHASE 02 - Authentication
- [V] PHASE 03 - User Management and RBAC
- [V] PHASE 04 - Family Members
- [V] PHASE 05 - Family Tree
- [x] PHASE 06 - Document Vault
- [x] System Settings and Dashboard (added by the owner)
- [x] PHASE 07 - Photo and Video Gallery
- [x] PHASE 08 - Children Management
- [x] PHASE 09 - Insurance Management
- [x] PHASE 10 - Vehicle Management
- [x] PHASE 11 - Property and Assets
- [x] PHASE 12 - Financial Management
- [x] PHASE 13 - Contacts and Emergency
- [x] PHASE 14 - Calendar and Reminders
- [x] PHASE 15 - Notes and Household Information
- [ ] PHASE 16 - Global Search and AI (postponed by the owner)
- [x] PHASE 17 - PWA and Mobile Optimization
- [x] PHASE 18 - Final Security and Production Readiness

## Progress Log

Newest first. Files named in older entries may no longer exist; they are in the Git history.

- 2026-12-31: Login with a username, version 0.20.0, and backup removed, both asked for by the owner, on branch `feature/username-login` (from `main`). New patch: `0016_username`, applied to the local database, not yet on the server. The old version also works with the changed database, so the patch comes first.
- 2026-12-31: Pull request 2 merged by the owner. CI passes on GitHub, and CD deployed version 0.19.0 for the first time. The owner created the database on the server. CI builds with `docker build`, because GitHub does not allow the host network of `docker-compose.yml`, and tests the backup with `sudo`, like on the server.
- 2026-12-31: `compose.yaml`, folders, owners and image names now have the same form as expenses-trackers on the server, asked for by the owner.
- 2026-12-31: Playbook and CD changed to the layout of the server, asked for by the owner. Everything except Ansible itself was rehearsed in temporary containers.
- 2026-12-30: Ansible playbook for the deployment added, asked for by the owner, on branch `feature/ci-cd`. Its syntax is checked; it has not run yet.
- 2026-12-30: `ci.yml` and `cd.yml` added, asked for by the owner, on branch `feature/ci-cd` (from `main`).
- 2026-12-30: Branch `main` made from `feature/clean-structure`, pushed, and set as the default on GitHub, asked for by the owner.
- 2026-12-30: Project cleaned up, asked for by the owner, on branch `feature/clean-structure` (from `feature/phase-18-production-readiness`). No change in the database or in what the app does. Backups moved to `~/family-vault-backups`.
- 2026-12-30: Scanned for malware, secrets and vulnerabilities, asked for by the owner: nothing harmful found. The app image no longer contains npm and gets the newest system fixes. `feature/phase-18-production-readiness` pushed to GitHub, asked for by the owner.
- 2026-12-30: Phase 18 built and tested on branch `feature/phase-18-production-readiness` (from `feature/phase-17-pwa-mobile`). No database patch. New: full backup, tested restore, check of files against records, setup and guides for the server. Everything was rehearsed in temporary containers; nothing was deployed.
- 2026-12-30: The app container starts again by itself with Docker. Pushed to GitHub with Phase 17, asked for by the owner.
- 2026-12-29: `feature/phase-17-pwa-mobile` pushed to GitHub, asked for by the owner.
- 2026-12-29: Phase 17 built and tested on branch `feature/phase-17-pwa-mobile` (from `feature/phase-15-notes-household`). No database patch. The app keeps its public files in the browser: after a change load the page twice (skill `app-shell`).
- 2026-12-29: `feature/phase-15-notes-household` pushed to GitHub, asked for by the owner. Phase 16 postponed.
- 2026-12-29: Phase 15 built and tested on branch `feature/phase-15-notes-household` (from `feature/phase-14-calendar`). New patch: `0015_notes_household`, applied to the local database. The assets of the Property page moved to their own Inventory page with warranties; same data and API. The check for private things is now shared: `maySee()` in `OwnedItems`.
- 2026-12-29: `feature/phase-14-calendar` pushed to GitHub, asked for by the owner. Phase 15 started.
- 2026-12-29: Phase 14 built and tested on branch `feature/phase-14-calendar` (from `feature/phase-13-contacts-emergency`). New patch: `0014_calendar_reminders`, applied to the local database. Dates of all modules now come from one place, `DatesService`: skill `calendar`.
- 2026-12-29: `feature/phase-13-contacts-emergency` pushed to GitHub, asked for by the owner. Phase 14 started.
- 2026-12-29: Phase 13 built and tested on branch `feature/phase-13-contacts-emergency` (from `feature/phase-12-finances`). New patch: `0013_contacts_emergency`, applied to the local database. Adults see emergency information by default, and every visit is logged.
- 2026-12-29: `feature/phase-12-finances` pushed to GitHub, asked for by the owner. Phase 13 started.
- 2026-12-29: Phase 12 built and tested on branch `feature/phase-12-finances` (from `feature/apps-folder`). New patch: `0012_finances`, applied to the local database. Finances are visible only to administrators by default. Code for things with records and documents is now shared: skill `owned-item`.
- 2026-12-29: Checked for sensitive data, made `.gitignore` stricter, and pushed `feature/phase-11-property`, `feature/guides` and `feature/apps-folder` to GitHub, asked for by the owner.
- 2026-12-29: Files moved into `apps/` and unused ones removed, asked for by the owner, on branch `feature/apps-folder` (from `feature/guides`). No change in behaviour and no database patch.
- 2026-12-28: Guide button with help for every page, asked for by the owner, on branch `feature/guides` (from `feature/phase-11-property`). No database patch.
- 2026-12-28: Phase 11 built and tested on branch `feature/phase-11-property` (from `feature/phase-10-vehicles`). New patch: `0011_property`, applied to the local database. Code for records, linked photos and documents is now shared: skills `family-records` and `photo-links`.
- 2026-12-28: `feature/premium-redesign` and `feature/phase-10-vehicles` pushed to GitHub, asked for by the owner.
- 2026-12-28: Phase 10 and six colour themes built and tested on branch `feature/phase-10-vehicles` (from `feature/premium-redesign`). New patch: `0010_vehicles`, applied to the local database.
- 2026-12-28: Removed moving the storage folder from Settings, asked for by the owner. Default folder: `storage/`. No database patch; the column `system_settings.storage_root` is unused.
- 2026-12-28: Second complete redesign, now premium and calm, of all pages on branch `feature/premium-redesign` (from `feature/ui-redesign`, not on GitHub yet). Approved by the owner. The report with pictures was removed on 2026-12-29 and is still in the Git history. New demo pictures. No backend change and no database patch.
- 2026-12-28: README.md is now a landing page with pictures for sharing. Setup and commands are in its lower half. Update it and `docs/images/` when a module is added.
- 2026-12-28: Complete visual redesign of all pages as a metro map, on branch `feature/ui-redesign` (from `feature/component-library`). Rejected by the owner and replaced. No backend change and no database patch.
- 2026-12-28: Interface components in their own folders, with new modal, drawer, wizard, toast, dropdown and drop zone, on branch `feature/component-library`. No database patch needed.
- 2026-12-28: Photos in the family tree, asked for by the owner, on branch `feature/family-tree-photos` (from `feature/phase-09-insurance` on GitHub). No database patch needed.
- 2026-12-24: Prepared for GitHub: stricter `.gitignore`, `prompt.md` for setting up a new device. The history on GitHub uses a private email address, so its commit numbers differ from the old laptop. Continue from GitHub, not from the old laptop's copy.
- 2026-12-23: Added instructions for continuing on another computer to README.md and this file.
- 2026-12-23: Phase 09, demo data and a new animated design built and tested on branch `feature/phase-09-insurance`. New patch: `0009_insurance`, applied to the local database.
- 2026-12-23: Phase 08 built and tested on branch `feature/phase-08-children`. New patch: `0008_children`, applied to the local database.
- 2026-12-23: Phase 07 built and tested on branch `feature/phase-07-gallery`. New patch: `0007_gallery`, applied to the local database.
- 2026-12-23: System Settings and Dashboard built and tested on branch `feature/system-settings-dashboard`. New patch: `0006_system_settings`.
- 2026-12-23: Phase 06 built and tested on branch `feature/phase-06-document-vault`. New patch: `0005_documents`.
- 2026-12-23: Phases 03, 04 and 05 USER VERIFIED by the owner. Switched to database `pdb`. Phase 06 started.
- 2026-12-23: Phase 05 built and tested on branch `feature/phase-05-family-tree`. No database patch needed.
- 2026-12-23: Phase 04 built and tested on branch `feature/phase-04-family-members`.
- 2026-12-23: Phase 03 built and tested on branch `feature/phase-03-user-management`. Continuing automatically, as the owner decided.
- 2026-12-23: Phase 02 USER VERIFIED by the owner. Phase 03 started.
- 2026-12-23: Phase 02 built and tested on branch `feature/phase-02-authentication`. Details in docs/PROJECT_STATUS.md.
- 2026-12-23: Phase 01 USER VERIFIED by the owner. Phase 02 started.
- 2026-12-23: Phase 01 built and tested on branch `feature/phase-01-foundation`. Details in docs/PROJECT_STATUS.md.
- 2026-12-23: Master information saved to CLAUDE.md. No application code written yet.
