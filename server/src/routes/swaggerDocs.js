/**
 * Central OpenAPI JSDoc for LuxuryStay HMS.
 * Kept in one file so route files stay lean; `generateSwagger.js` globs
 * `routes/*.js`, which picks this up automatically.
 *
 * @swagger
 * components:
 *   securitySchemes:
 *     bearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *   responses:
 *     Unauthorized:
 *       description: Authentication required or token invalid/expired
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Error'
 *     Forbidden:
 *       description: Role does not permit this action
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Error'
 *     ValidationError:
 *       description: Validation failed
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Error'
 *   schemas:
 *     Error:
 *       type: object
 *       properties:
 *         success: { type: boolean, example: false }
 *         status: { type: integer, example: 400 }
 *         message: { type: string, example: Validation failed }
 *         errors:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               field: { type: string }
 *               message: { type: string }
 *     AuthPayload:
 *       type: object
 *       properties:
 *         accessToken: { type: string }
 *         user:
 *           type: object
 *           properties:
 *             id: { type: string }
 *             email: { type: string, format: email }
 *             role: { type: string, enum: [admin, staff, guest] }
 *             staffRole: { type: string, enum: [manager, receptionist, housekeeping, maintenance], nullable: true }
 *             isEmailVerified: { type: boolean }
 */

/**
 * @swagger
 * tags:
 *   - name: Auth
 *   - name: Users
 *   - name: Rooms
 *   - name: Reservations
 *   - name: Invoices
 *   - name: Services
 *   - name: Feedback
 *   - name: ServiceRequests
 *   - name: Settings
 *   - name: Notifications
 *   - name: AuditLogs
 *   - name: Housekeeping
 *   - name: Maintenance
 *   - name: Reports
 *
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a guest account (6-digit Gmail verification follows)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, email, password]
 *             properties:
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string, description: "Min 8 chars incl. upper/lower/number/symbol" }
 *     responses:
 *       201: { description: Registered, content: { application/json: { schema: { $ref: '#/components/schemas/AuthPayload' } } } }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       409: { description: Email already registered }
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Login with email + password (sets httpOnly cookies)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Logged in, content: { application/json: { schema: { $ref: '#/components/schemas/AuthPayload' } } } }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 * /api/auth/verify-email:
 *   post:
 *     tags: [Auth]
 *     summary: Verify a guest email with the 6-digit code
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code]
 *             properties:
 *               email: { type: string, format: email }
 *               code: { type: string, example: "123456" }
 *     responses:
 *       200: { description: Email verified }
 *       400: { $ref: '#/components/responses/ValidationError' }
 * /api/auth/resend-verify:
 *   post:
 *     tags: [Auth]
 *     summary: Resend the verification code
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Code resent }
 * /api/auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Exchange the refresh-token cookie for a new access token
 *     responses:
 *       200: { description: Token refreshed }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 * /api/auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Logout and revoke the refresh token
 *     responses:
 *       200: { description: Logged out }
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Current user profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Profile }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Request a password-reset token by email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: If the account exists, a reset email was sent }
 * /api/auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Reset password with the emailed token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, token, newPassword]
 *             properties:
 *               email: { type: string, format: email }
 *               token: { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200: { description: Password updated }
 *       400: { $ref: '#/components/responses/ValidationError' }
 * /api/auth/change-password:
 *   post:
 *     tags: [Auth]
 *     summary: Change own password (authenticated)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200: { description: Password changed }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 * /api/auth/google:
 *   get:
 *     tags: [Auth]
 *     summary: Start Google OAuth (Gmail addresses only; 503 when unconfigured)
 *     responses:
 *       302: { description: Redirect to Google consent }
 *       503: { description: Google login not configured }
 *
 * /api/users:
 *   get:
 *     tags: [Users]
 *     summary: List users (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated users }
 *       403: { $ref: '#/components/responses/Forbidden' }
 * /api/users/staff:
 *   post:
 *     tags: [Users]
 *     summary: Create a staff account (admin; password-only, email auto-verified)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Staff created }
 *       403: { $ref: '#/components/responses/Forbidden' }
 * /api/users/{id}:
 *   get:
 *     tags: [Users]
 *     summary: Get a user by id (own profile or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: User }
 *   patch:
 *     tags: [Users]
 *     summary: Update a user profile
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 *   delete:
 *     tags: [Users]
 *     summary: Delete a user (admin; the fixed admin account cannot be deleted)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Deleted }
 *       403: { $ref: '#/components/responses/Forbidden' }
 * /api/users/{id}/status:
 *   patch:
 *     tags: [Users]
 *     summary: Set account status active|inactive|suspended (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Status updated }
 * /api/users/{id}/duty:
 *   patch:
 *     tags: [Users]
 *     summary: Toggle staff on-duty flag
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Duty updated }
 *
 * /api/rooms/inventory:
 *   get:
 *     tags: [Rooms]
 *     summary: Room inventory with summary counts (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ rooms, pagination, summary }" }
 * /api/rooms/status-summary:
 *   get:
 *     tags: [Rooms]
 *     summary: Room counts grouped by status (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Status summary }
 * /api/rooms/types:
 *   post:
 *     tags: [Rooms]
 *     summary: Create a room type (admin; optional multipart image upload)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Room type created }
 *       503: { description: Image upload not configured (Cloudinary) }
 * /api/rooms/{id}/status:
 *   patch:
 *     tags: [Rooms]
 *     summary: Update room status (admin/staff). occupied→available coerces to cleaning.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 *
 * /api/reservations:
 *   get:
 *     tags: [Reservations]
 *     summary: List reservations with filters (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated reservations }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   post:
 *     tags: [Reservations]
 *     summary: Create a reservation (guest or public booking). Overlap → 409 with suggestions.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [room, checkIn, checkOut]
 *             properties:
 *               room: { type: string }
 *               checkIn: { type: string, format: date-time }
 *               checkOut: { type: string, format: date-time }
 *               guests: { type: integer }
 *               source: { type: string, enum: [website, booking.com, front-desk, phone] }
 *     responses:
 *       201: { description: Reservation created (status confirmed) }
 *       409: { description: Overlapping active booking; `suggestions` lists alternative rooms }
 * /api/reservations/mine:
 *   get:
 *     tags: [Reservations]
 *     summary: The signed-in guest's own reservations
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Own reservations }
 * /api/reservations/today:
 *   get:
 *     tags: [Reservations]
 *     summary: Today's arrivals/departures (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Today view }
 * /api/reservations/stats:
 *   get:
 *     tags: [Reservations]
 *     summary: Reservation statistics (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/reservations/{id}:
 *   get:
 *     tags: [Reservations]
 *     summary: Get one reservation
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Reservation }
 *   patch:
 *     tags: [Reservations]
 *     summary: Update a reservation
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 * /api/reservations/{id}/check-in:
 *   patch:
 *     tags: [Reservations]
 *     summary: Check in (admin/manager/receptionist); room becomes occupied
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Checked in }
 * /api/reservations/{id}/check-out:
 *   patch:
 *     tags: [Reservations]
 *     summary: Check out; room→cleaning, auto housekeeping task, draft invoice finalised
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Checked out }
 * /api/reservations/{id}/cancel:
 *   post:
 *     tags: [Reservations]
 *     summary: Cancel a reservation
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Cancelled }
 *
 * /api/invoices:
 *   get:
 *     tags: [Invoices]
 *     summary: List invoices (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated invoices }
 *   post:
 *     tags: [Invoices]
 *     summary: Create an invoice (admin/staff); taxes snapshotted from settings
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Invoice created }
 * /api/invoices/stats:
 *   get:
 *     tags: [Invoices]
 *     summary: Revenue/outstanding KPIs (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/invoices/{id}:
 *   get:
 *     tags: [Invoices]
 *     summary: Get one invoice
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Invoice }
 * /api/invoices/{id}/line-item:
 *   post:
 *     tags: [Invoices]
 *     summary: Add a line item (admin/staff; draft invoices only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 * /api/invoices/{id}/line-item/{itemId}:
 *   patch:
 *     tags: [Invoices]
 *     summary: Update a line item
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string } }
 *       - { name: itemId, in: path, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Updated }
 *   delete:
 *     tags: [Invoices]
 *     summary: Remove a line item
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string } }
 *       - { name: itemId, in: path, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Updated }
 * /api/invoices/{id}/payment:
 *   post:
 *     tags: [Invoices]
 *     summary: Record a payment (overpayment rejected)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Payment recorded }
 *       400: { $ref: '#/components/responses/ValidationError' }
 * /api/invoices/{id}/email:
 *   post:
 *     tags: [Invoices]
 *     summary: Email the invoice PDF to the guest
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Sent }
 * /api/invoices/{id}/pdf:
 *   get:
 *     tags: [Invoices]
 *     summary: Download the invoice PDF
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: application/pdf }
 * /api/invoices/{id}/cancel:
 *   patch:
 *     tags: [Invoices]
 *     summary: Cancel an invoice (admin; paid invoices blocked)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Cancelled }
 *
 * /api/services:
 *   get:
 *     tags: [Services]
 *     summary: List chargeable services (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Services }
 *   post:
 *     tags: [Services]
 *     summary: Create a service charge (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Created }
 * /api/services/{id}:
 *   patch:
 *     tags: [Services]
 *     summary: Update a service (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 *   delete:
 *     tags: [Services]
 *     summary: Delete a service (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Deleted }
 *
 * /api/feedback:
 *   get:
 *     tags: [Feedback]
 *     summary: List feedback (public, paginated)
 *     responses:
 *       200: { description: Paginated feedback }
 *   post:
 *     tags: [Feedback]
 *     summary: Submit feedback for a completed stay (verified guest)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Submitted }
 * /api/feedback/stats:
 *   get:
 *     tags: [Feedback]
 *     summary: Sentiment/rating stats (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/feedback/{id}/reply:
 *   patch:
 *     tags: [Feedback]
 *     summary: Reply to feedback (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Replied }
 *
 * /api/service-requests:
 *   get:
 *     tags: [ServiceRequests]
 *     summary: List service requests (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated requests }
 *   post:
 *     tags: [ServiceRequests]
 *     summary: Create a service request (guest)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Created }
 * /api/service-requests/mine:
 *   get:
 *     tags: [ServiceRequests]
 *     summary: Own service requests (guest)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Own requests }
 * /api/service-requests/{id}/status:
 *   patch:
 *     tags: [ServiceRequests]
 *     summary: Update request status (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 * /api/service-requests/{id}/assign:
 *   patch:
 *     tags: [ServiceRequests]
 *     summary: Assign a request (admin/manager)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Assigned }
 *
 * /api/settings:
 *   get:
 *     tags: [Settings]
 *     summary: Get property settings (admin; secrets masked)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Settings }
 *   patch:
 *     tags: [Settings]
 *     summary: Update settings (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Updated }
 * /api/settings/integrations/{name}:
 *   patch:
 *     tags: [Settings]
 *     summary: Update one integration (stripe|bookingCom|twilio|mailgun) (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: name, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 *
 * /api/notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: List own notifications
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Notifications }
 * /api/notifications/unread-count:
 *   get:
 *     tags: [Notifications]
 *     summary: Unread notification count
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Count }
 * /api/notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark all notifications read
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Updated }
 * /api/notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark one notification read
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Updated }
 *
 * /api/audit-logs:
 *   get:
 *     tags: [AuditLogs]
 *     summary: List audit logs (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated audit logs }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *
 * /api/housekeeping:
 *   get:
 *     tags: [Housekeeping]
 *     summary: List tasks (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated tasks }
 *   post:
 *     tags: [Housekeeping]
 *     summary: Create a task (admin/manager)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Created }
 * /api/housekeeping/stats:
 *   get:
 *     tags: [Housekeeping]
 *     summary: Task statistics (admin/manager)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/housekeeping/team-workload:
 *   get:
 *     tags: [Housekeeping]
 *     summary: Per-housekeeper workload (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Workload }
 * /api/housekeeping/my-tasks:
 *   get:
 *     tags: [Housekeeping]
 *     summary: Tasks assigned to the signed-in housekeeper
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Own tasks }
 * /api/housekeeping/{id}/assign:
 *   patch:
 *     tags: [Housekeeping]
 *     summary: Assign a task to a housekeeper (admin/manager)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Assigned }
 * /api/housekeeping/{id}/start:
 *   patch:
 *     tags: [Housekeeping]
 *     summary: Start a task (assigned housekeeper or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Started }
 *       403: { $ref: '#/components/responses/Forbidden' }
 * /api/housekeeping/{id}/complete:
 *   patch:
 *     tags: [Housekeeping]
 *     summary: Complete a task; reported issues auto-create maintenance requests
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Completed }
 *
 * /api/maintenance:
 *   get:
 *     tags: [Maintenance]
 *     summary: List requests (admin/staff)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated requests }
 *   post:
 *     tags: [Maintenance]
 *     summary: Report an issue (staff or guest)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: "Created with MNT-<year>-<seq> number" }
 * /api/maintenance/stats:
 *   get:
 *     tags: [Maintenance]
 *     summary: Request statistics incl. open count (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 * /api/maintenance/{id}/assign:
 *   patch:
 *     tags: [Maintenance]
 *     summary: Assign to maintenance staff (admin/manager)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Assigned }
 * /api/maintenance/{id}/start:
 *   patch:
 *     tags: [Maintenance]
 *     summary: Start work (maintenance/admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Started }
 * /api/maintenance/{id}/resolve:
 *   patch:
 *     tags: [Maintenance]
 *     summary: Resolve a request (maintenance/admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Resolved }
 *
 * /api/reports/dashboard:
 *   get:
 *     tags: [Reports]
 *     summary: Dashboard KPIs + 7-day revenue + activity (admin/staff; 60s cache)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Dashboard payload }
 * /api/reports/revenue/monthly:
 *   get:
 *     tags: [Reports]
 *     summary: Monthly revenue for a year (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: year, in: query, schema: { type: integer } }]
 *     responses:
 *       200: { description: Monthly series }
 * /api/reports/revenue/by-room-type:
 *   get:
 *     tags: [Reports]
 *     summary: Revenue grouped by room type (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Breakdown }
 * /api/reports/bookings/by-source:
 *   get:
 *     tags: [Reports]
 *     summary: Booking counts by source (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Breakdown }
 * /api/reports/guests/demographics:
 *   get:
 *     tags: [Reports]
 *     summary: Guest demographics (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Demographics }
 * /api/reports/occupancy/trend:
 *   get:
 *     tags: [Reports]
 *     summary: Occupancy trend, `days` capped at 90 (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ name: days, in: query, schema: { type: integer, default: 30 } }]
 *     responses:
 *       200: { description: Trend }
 */

module.exports = {};
