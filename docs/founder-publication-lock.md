# Founder publication lock

The public corporate website at `https://ifcdcbarbersapp.com` is under a Founder-controlled publication lock.

## Public professional directory

Only the verified account `3df86e72-8999-4633-bca7-2274b57b5b4f` (`IFCDC Barbers`) is authorized to appear on public website listings. Public authorization uses that verified account ID. Style and portfolio records are filtered by their owner barber ID. Legacy profiles appear publicly only when a verified ownership link ties them to that account ID.

Registration, account activation, and profile updates do not publish an account. New barber records default to unpublished (`booking_hidden = true`).

Unauthorized accounts remain in the database with their appointments, history, and internal records. They are omitted from public APIs, directories, search surfaces, and storefront pages.

## Beauty Supply

The public storefront is a Coming Soon presentation. Promotional preview images are not inventory and are not purchasable. Public catalog APIs return no products while the lock is on. Seller registration, inventory management, and PayPal development remain on private routes. Live Beauty checkout stays closed.

## Change control

Public website content, layout, and listings change only with Founder authorization. Auto-Deploy stays disabled. Development continues on isolated branches and preview environments. A public deploy requires a separate Founder approval.
