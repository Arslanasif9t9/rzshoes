# R.Z Shoes Full-Stack Website Plan

## Project goal

Uploaded references ko visual source bana kar R.Z Shoes ki premium black-and-gold, mobile-first ecommerce website tayar karni hai. Pehli priority simple buying journey, strong product presentation, trust signals, WhatsApp conversion aur fast mobile experience hogi.

Reference images se nazar aane wali brand information:

- Brand: **R.Z Shoes**
- Positioning: ladies footwear, “Walk with Confidence / Shine with Style”
- Phone / WhatsApp: **+92-370-01800-95**
- Email: **rzshoes.pk@gmail.com**
- Store: **Khajoor Wali Gali, Narowal, Punjab, Pakistan**
- Hours: **Monday–Sunday, 10:00 AM–10:00 PM**
- Main promises: cash on delivery, fast delivery, easy exchange, premium quality

These details will be copied from the references initially, then checked before launch because they were read from screenshots.

## Visual and user-experience direction

- Closely reproduce the reference composition: slim announcement bar, logo/navigation header, full-width shoe banner, trust strip, circular category row, product grid, promotional panels, testimonials, store/location section, newsletter and detailed footer.
- Preserve the luxury black, charcoal and warm-gold identity, elegant display headings and clean readable body text.
- Use the supplied screenshots as visual references, not as page images. The logo and shoe/store photographs will need original files or closely matched generated assets during Phase 1.
- Keep browsing direct: prominent categories, prices, product status, clear WhatsApp/order actions and minimal distractions.
- Mobile treatment will be intentionally designed rather than compressed desktop: compact header, accessible menu, swipeable categories/products, large tap areas, sticky purchase action where useful and no horizontal overflow.
- Marketing focus: first-screen value proposition, delivery/COD reassurance near purchase points, scarcity only when truthful, social proof, offer banners, new/best-seller badges and repeated but non-intrusive WhatsApp access.
- Use subtle motion for banner transitions and product interactions, with reduced-motion support.

## Phase 1 — Reference-matched storefront UI

Build a frontend-only version with sample product data and working interface behavior; no login, database or real checkout yet.

### Pages and routes

- `/` — complete reference-style homepage
- `/shop` — all products with category, price and sort controls
- `/new-arrivals` — new collection listing
- `/best-sellers` — popular products listing
- `/sale` — discounted products listing
- `/about` — brand and store story
- `/contact` — contact details, map area and WhatsApp/contact actions
- `/policies/returns`, `/policies/shipping`, `/policies/privacy`, `/terms` — readable policy shells using only confirmed wording

### Homepage sections

1. Location, COD and support announcement bar
2. Responsive brand header with search, account, favourites and cart icons
3. Large campaign banner with Shop Now and WhatsApp actions
4. COD, delivery, exchange, quality and support trust strip
5. Circular categories: heels, sandals, pumps, flats, wedges, new arrivals and sale
6. Featured/trending products with image, name, price, badge, rating display and WhatsApp action
7. Offer/new-collection promotional panels
8. Why Choose R.Z Shoes trust benefits
9. Customer testimonials carousel
10. Store information and map presentation
11. Newsletter form UI
12. Footer with useful links, contact details, social links and payment/COD indicators
13. Floating WhatsApp button

### Phase 1 completion checks

- Close visual comparison with both reference screenshots
- Desktop, tablet and key mobile viewport review
- Keyboard accessibility, readable contrast and usable focus states
- No overlapping text, clipped controls or layout shifts
- Fast-loading optimized imagery and descriptive alt text
- Unique page titles/descriptions and social metadata

## Phase 2 — Products, secure admin and WhatsApp buying

Enable **Lovable Cloud** at the start of this phase for product data, image storage and secure admin login.

### Authentication and security

- Email/password admin login only; no separate user profile table, as requested.
- No public admin signup. Initial admin access will be assigned securely.
- Roles stay in a separate protected roles table and are verified on the server; hiding admin pages in the browser will never be treated as security.
- Protected admin area with logout and safe session handling.

### Public routes

- `/product/$slug` — shareable product detail page
- Product page content: gallery, product name/ID, price, sale price, category, available sizes/colors, stock status, description, delivery/exchange reassurance and related products
- **Buy on WhatsApp** opens WhatsApp with a prepared message containing product name, product ID/SKU, product-page URL, chosen size/color and quantity.

### Admin routes

- `/admin/login` — focused admin sign-in
- `/admin` — concise overview: product totals, low stock and recent changes
- `/admin/products` — search/filter product list
- `/admin/products/new` — add product
- `/admin/products/$productId/edit` — edit product
- `/admin/categories` — category management
- `/admin/settings/store` — phone, email, address, hours, social links, homepage notices and WhatsApp number

### Product management

- Add, edit, publish/unpublish and delete products with confirmation
- Multiple product images, cover image ordering, SKU/product ID, slug, regular/sale price, stock, category, sizes, colors, featured/new/best-seller flags and SEO fields
- Public catalog shows only published products; admin can still view drafts
- Image validation and clear empty/error/success states

## Phase 3 — Cart, checkout and order management

### Customer journey

- Persistent cart with size/color/quantity selection
- Cart drawer/page, quantity editing, removal, subtotal and delivery summary
- `/checkout` with customer name, phone, email if supplied, address, city, notes and selected payment method
- Pakistan-first checkout with Cash on Delivery; online payment remains optional until a provider is chosen
- Order confirmation page with order number and WhatsApp handoff option
- Stock validation before order placement and safe duplicate-submit prevention

### Admin order routes

- `/admin/orders` — searchable/filterable orders
- `/admin/orders/$orderId` — customer, items, totals, notes and timeline
- Statuses: new, confirmed, processing, shipped, delivered and cancelled
- Admin can update status, add internal notes and open the customer conversation on WhatsApp
- Dashboard summaries for new orders, revenue, low stock and best-selling products

### Data model

- Products, product images, categories, variants/inventory
- Orders, order items and order-status history
- Store settings and optional newsletter subscriptions
- Prices stored consistently, with order-time item snapshots so later product edits do not change old orders

## Phase 4 — Recommended growth and improvement backlog

Prioritize after real usage data is available:

1. Product search with typo tolerance and stronger filters
2. Customer accounts, saved addresses, wishlist and order tracking
3. Abandoned-cart recovery through consent-based WhatsApp/email
4. Coupon codes, scheduled offers and campaign landing pages
5. Product reviews with admin approval and verified-purchase labels
6. Back-in-stock alerts and low-stock notifications
7. Analytics for banner clicks, product views, WhatsApp clicks, cart and checkout conversion
8. SEO enhancements: structured product data, sitemap, canonical URLs and share previews
9. Inventory reports and downloadable order summaries
10. Optional Urdu/English language switch and internationalization-ready content
11. Performance monitoring, automated backups and admin activity history
12. Optional online payment integration after provider and business requirements are confirmed

## Technical approach

- Continue with the existing React/TanStack application and Tailwind design-token system.
- Keep public catalog pages crawlable and fast; load data through server functions once Cloud is enabled.
- Use semantic reusable sections and controls so Phase 1 UI can receive live data in Phase 2 without a visual rebuild.
- Product URLs use readable slugs; admin URLs remain clear and predictable because authorization, not a secret URL, provides security.
- All database tables will use least-privilege access policies. Public visitors may only read published catalog data; admin writes require authenticated server-side role checks.
- Uploaded media will use managed asset/storage handling rather than embedding large files directly in the project.

## Delivery sequence

```text
Phase 1: Reference-matched responsive UI
   ↓ visual approval
Phase 2: Cloud + admin login + live products + WhatsApp product flow
   ↓ catalog/admin approval
Phase 3: Cart + checkout + orders + admin order workflow
   ↓ end-to-end order testing
Phase 4: Data-led growth, retention and operational improvements
```

Each phase will be reviewed on desktop and mobile before the next begins. Phase 1 will start only after this plan is approved.