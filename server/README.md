# Server configuration

## Admin support web push

Admin support notifications require HTTPS (except on localhost), the Prisma
subscription table, and VAPID keys. Generate a key pair with
`npx web-push generate-vapid-keys`, then configure these server environment
variables:

```env
VAPID_PUBLIC_KEY=<generated public key>
VAPID_PRIVATE_KEY=<generated private key>
VAPID_SUBJECT=mailto:<valid support contact email>
```

Apply the Prisma schema with `npx prisma db push`. Admins can enable browser
notifications by opening the support-chat icon and granting the browser's
notification permission. New customer support conversations are then delivered
to subscribed admins.

## Notification log recipients

Notification delivery logs include the destination in masked form (email local
part or last four phone digits) and retain channel content, delivery status,
source, and provider response when available. Apply the Prisma schema with
`npx prisma db push` to add the recipient field to existing installations.
