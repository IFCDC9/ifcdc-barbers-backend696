# Founder publication lock

The public corporate website at `https://ifcdcbarbersapp.com` is under a Founder-controlled publication lock.

## Public professional directory

Only the verified account `3df86e72-8999-4633-bca7-2274b57b5b4f` (`IFCDC Barbers`) is authorized to appear on public website listings. Public authorization uses that verified account ID. Legacy name, slug, and numeric profile requests are resolved to the verified account before any public style, portfolio, or website response is allowed.

Registration, account activation, and profile updates do not publish an account. New barber records default to unpublished (`booking_hidden = true`).

Unauthorized accounts remain in the database with their appointments, history, and internal records. They are omitted from public APIs, directories, search surfaces, and storefront pages.

## Beauty Supply

The public storefront is a Coming Soon presentation. Promotional preview images are not inventory and are not purchasable. Public catalog APIs return no products while the lock is on. Seller registration, inventory management, and PayPal development remain on private routes. Live Beauty checkout stays closed.

## Change control

Public website content, layout, and listings change only with Founder authorization. Auto-Deploy stays disabled. Development continues on isolated branches and preview environments. A public deploy requires a separate Founder approval.
