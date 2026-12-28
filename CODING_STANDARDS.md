# Coding standards

The goal is a codebase that stays **light, typesafe and readable**. When two rules pull in different directions, pick the option that leaves less code to read.

1. [Type safety](#1-type-safety)
2. [Functions](#2-functions)
3. [Code organization](#3-code-organization)
4. [Backend](#4-backend)
5. [Frontend](#5-frontend)
6. [Keep the codebase light](#6-keep-the-codebase-light)

---

## 1. Type safety

### 1.1 Type as narrowly as possible

Use literal unions and branded types (`IsoDate`, `Timezone`…) over `string` / `number`. The narrower the type, the more bugs the compiler catches for free.

❌ No-go

```ts
type Invoice = { status: string; dueDate: string }
```

✅ Go

```ts
type Invoice = { status: 'draft' | 'sent' | 'paid'; dueDate: IsoDate }
```

### 1.2 Never cast

No `as X`, no `!` non-null assertions, no `any`. If the compiler can't prove it, prove it yourself with a type guard or an asserter. (`as const` and `satisfies` are fine: they narrow, they don't lie.) A caught error is narrowed with `assertInstanceOf(error, SomeError)`, which rethrows any other error, not with `if (!(error instanceof SomeError)) throw error`.

❌ No-go

```ts
const site = sites.find(({ id }) => id === siteId) as Site
const pdl = site.pdl!
```

✅ Go

```ts
const site = sites.find(({ id }) => id === siteId)
if (site === undefined) {
  throw new NotFoundError({ siteId })
}

// or, when the check is reused
export const assertDefined: <VALUE>(value: VALUE | undefined, message: string) => asserts value is VALUE = (
  value,
  message,
) => {
  if (value === undefined) throw new Error(message)
}
```

### 1.3 Model variants as discriminated unions

When a value can be in several shapes, give it a discriminant instead of a bag of optional fields.

❌ No-go

```ts
type Contract = { kind: string; fixedPrice?: number; indexedOn?: string; margin?: number }
```

✅ Go

```ts
type Contract = { kind: 'fixed'; fixedPrice: number } | { kind: 'indexed'; indexedOn: MarketIndex; margin: number }
```

### 1.4 Let typed libraries carry the types end to end

Types come from the source of truth, not from hand-written duplicates:

- **ts-rest** for API contracts (request, response, status codes)
- **Kysely** for DB queries (row types inferred from the schema)
- **zod** for form schemas (`z.infer`)

❌ No-go

```ts
const res = await fetch(`/api/sites/${siteId}`)
const site: Site = await res.json()

const rows = await sql`SELECT * FROM site WHERE id = ${siteId}`.execute(db)
```

✅ Go

```ts
const { data } = useAdminGetSite({ params: { siteId } })

const site = await db.selectFrom('site').select(['id', 'name', 'pdl']).where('id', '=', siteId).executeTakeFirst()
```

### 1.5 Name type parameters in upper case

Name a generic type parameter in upper case, after what it holds, so it stands out from the concrete types around it. ESLint enforces it (`@typescript-eslint/naming-convention`).

❌ No-go

```ts
const parse = <T>(schema: z.ZodType<T>, input: unknown): T => …
```

✅ Go

```ts
const parse = <OUTPUT>(schema: z.ZodType<OUTPUT>, input: unknown): OUTPUT => …
```

---

## 2. Functions

### 2.1 Avoid nesting

Flat code reads top to bottom. Use early returns, extract a function or a component, and `switch` on discriminated unions (with exhaustiveness checking).

❌ No-go

```tsx
const label =
  contract.kind === 'fixed'
    ? `${contract.fixedPrice} €`
    : contract.margin > 0
      ? `${contract.indexedOn} + ${contract.margin}`
      : contract.indexedOn
```

✅ Go

```ts
const contractPriceLabel = (contract: Contract): string => {
  switch (contract.kind) {
    case 'fixed':
      return `${contract.fixedPrice} €`
    case 'indexed':
      return indexedPriceLabel(contract)
  }
}

const indexedPriceLabel = ({ indexedOn, margin }: IndexedContract): string =>
  margin > 0 ? `${indexedOn} + ${margin}` : indexedOn
```

### 2.2 Few arguments, named props

Past one obvious argument, take a single object and destructure it in the signature. Call sites become self-documenting and argument order stops mattering.

❌ No-go

```ts
const computeInvoice = (siteId: string, from: IsoDate, to: IsoDate, withTaxes: boolean) => …

computeInvoice(siteId, '2026-01-01', '2026-02-01', true)
```

✅ Go

```ts
const computeInvoice = ({ siteId, from, to, withTaxes }: { siteId: SiteId; from: IsoDate; to: IsoDate; withTaxes: boolean }) => …

computeInvoice({ siteId, from: '2026-01-01', to: '2026-02-01', withTaxes: true })
```

### 2.3 Pure functions

No hidden inputs: read `process.env`, `new Date()`, `Math.random()` and other side-effectful sources **once, at the entry point** (route handler, job, page) and pass them down explicitly. Pure functions are easier to read and trivial to test.

❌ No-go

```ts
const isContractActive = (contract: Contract) => contract.endDate > formatISO(new Date())

const storageUrl = (key: string) => `${process.env.STORAGE_URL}/${key}`
```

✅ Go

```ts
const isContractActive = ({ contract, today }: { contract: Contract; today: IsoDate }) => contract.endDate > today

const storageUrl = ({ baseUrl, key }: { baseUrl: string; key: string }) => `${baseUrl}/${key}`

// at the entry point
const today = dateOf(new Date(), timezone)
const baseUrl = env.STORAGE_URL
```

### 2.4 Name by what it does, make it reusable

Name a function after **what it does**, not where it is used. Generic names lead to generic parameters, which lead to reuse, which means less code.

❌ No-go

```ts
const parisDateStart = (date: Date) => …
const dashboardSiteRows = (sites: Site[]) => sites.filter(({ archived }) => !archived)
```

✅ Go

```ts
const getIsoDate = (date: Date, timezone: Timezone): IsoDate => …
const filterActiveSites = (sites: Site[]) => sites.filter(({ archived }) => !archived)
```

### 2.5 Document exported functions only, by what they do

Exported functions carry a short JSDoc: one sentence by default, three at most (needing more means the function does too much). Describe the input → output contract, never the caller: a doc that names a page, a feature or a use case goes stale as soon as a second caller appears. Don't restate the signature, and keep the "why" out of it (see 2.6). Non-exported functions are documented by their name alone.

❌ No-go

```ts
/** Used by the dashboard to hide archived sites in the sites table. */
export const filterActiveSites = (sites: Site[]) => sites.filter(({ archived }) => !archived)

/** Takes a contract and returns a string. */
const formatContractPrice = (contract: Contract): string => …
```

✅ Go

```ts
/** The sites that are not archived. */
export const filterActiveSites = (sites: Site[]) => sites.filter(({ archived }) => !archived)

const formatContractPrice = (contract: Contract): string => …
```

### 2.6 Comment only the quirks

Keep comments to a minimum. Code should read on its own: a clear structure, and variable and function names that say what they hold. Only comment non-obvious, specific quirks of the data, a library or an API, which no name could convey, once, where the quirk is handled.

❌ No-go

```ts
let total = 0
// Loop over the sites
for (const site of sites) {
  // Only keep active sites
  if (!site.archived) {
    // Add the consumption
    total += site.consumption
  }
}
```

✅ Go

```ts
const totalConsumption = filterActiveSites(sites).reduce((total, { consumption }) => total + consumption, 0)

// Enedis timestamps each load curve point at the end of its interval, not the start.
const intervalStart = subMinutes(point.timestamp, point.stepMinutes)
```

### 2.7 Functions are verbs, booleans are questions

Name a function with a verb saying what it does (`get`, `format`, `filter`, `build`, `cache`…). Name a boolean, and a function returning one, as a yes/no question (`is`, `has`, `can`, `should`…). React components (PascalCase nouns) and hooks (`use…`) keep their own conventions.

A state that may gain a third value is a `…Status` enum, not a boolean: `handlingStatus: 'toHandle' | 'handled'`, not `isToHandle`. A parameter holding an id is named after its entity (`invoiceId`, `siteId`), never a bare `id`. An endless loop is `while (true)`, not `for (;;)`.

❌ No-go

```ts
const siteLabel = (site: Site) => …
const active = sites.some(({ archived }) => !archived)
const coverable = (deliveryPoint: DeliveryPoint) => …
```

✅ Go

```ts
const formatSiteLabel = (site: Site) => …
const hasActiveSite = sites.some(({ archived }) => !archived)
const isCoverable = (deliveryPoint: DeliveryPoint) => …
```

### 2.8 Declare values next to their use

Code that is used together is defined together. Declare a value right before the statement that uses it, not ahead of unrelated steps: the reader shouldn't have to carry it in mind in between.

❌ No-go

```ts
const periods = getBillingPeriods({ contract, today })
const site = await getSite(siteId)
assertSiteIsActive(site)
const invoices = periods.map(period => computeInvoice({ site, period }))
```

✅ Go

```ts
const site = await getSite(siteId)
assertSiteIsActive(site)
const periods = getBillingPeriods({ contract, today })
const invoices = periods.map(period => computeInvoice({ site, period }))
```

### 2.9 No functions defined within functions

A named function declared in another function's body hides a dependency on its closure and lengthens its parent. Declare it at module level and pass what it reads as arguments (named, per 2.2). An inline callback (`.map(…)`, `onClick`, a hook's options) is not a definition and stays where it is used.

❌ No-go

```ts
export const settleInvoiceRoute = async ({ deliveryPointId, month }: InvoiceMessage) => {
  const logFailure = (label: string) => logger.error({ label, detail: { deliveryPointId, month } })

  logFailure('Relance de facture interrompue')
}
```

✅ Go

```ts
const logInvoiceFailure = ({ label, deliveryPointId, month }: InvoiceMessage & { label: string }) =>
  logger.error({ label, detail: { deliveryPointId, month } })

export const settleInvoiceRoute = async ({ deliveryPointId, month }: InvoiceMessage) => {
  logInvoiceFailure({ label: 'Relance de facture interrompue', deliveryPointId, month })
}
```

### 2.10 Name each condition, then return early

A predicate chaining conditions with `&&`, `||` and ternaries makes the reader decode them all at once. Open a block, give each condition a name (a question, per 2.7), and return as soon as it settles the answer.

❌ No-go

```ts
const isRenewable = (contract: Contract): boolean =>
  contract.status === 'active' &&
  (contract.kind === 'fixed' ? contract.endDate <= today : !contract.hasTerminationNotice)
```

✅ Go

```ts
const isRenewable = (contract: Contract): boolean => {
  const isInactive = contract.status !== 'active'
  if (isInactive) {
    return false
  }

  if (contract.kind === 'fixed') {
    const { endDate } = contract
    const hasEnded = endDate <= today

    return hasEnded
  }

  const { hasTerminationNotice } = contract

  return !hasTerminationNotice
}
```

### 2.11 Destructure instead of following nested paths

A path like `invoice.lines[0].metadata.contractId` makes the reader walk the whole object at each use. Destructure one level at a time, each value into its own name, and use the names.

❌ No-go

```ts
const contractId = line.metadata.contractId
const ref = deliveryPoint.contract.ref
```

✅ Go

```ts
const { metadata } = line
const { contractId } = metadata
const { contract } = deliveryPoint
const { ref } = contract
```

---

## 3. Code organization

### 3.1 Colocate

Code that is used together lives together. A helper used by one page lives in that page's folder, next to its single caller.

❌ No-go

```
frontend/src/lib/invoiceSimulationRows.ts   ← only used by InvoiceSimulationPage
frontend/src/pages/InvoiceSimulationPage.tsx
```

✅ Go

```
frontend/src/pages/invoiceSimulation/
├── InvoiceSimulationPage.tsx
└── simulationRows.ts
```

### 3.2 Share as low as possible, and only when needed

Don't share code that has a single user. When a second user appears, move it to the **lowest common ancestor** folder, not straight to the global `lib`.

❌ No-go

```
frontend/src/lib/siteTabLabel.ts   ← used by two tabs of the site page only
```

✅ Go

```
frontend/src/pages/site/
├── siteTabLabel.ts                ← shared by both tabs below
├── ConsumptionTab.tsx
└── ContractTab.tsx
```

### 3.3 Shared folders hold at most 7 files

When a shared folder (`lib`, `utils`, `components`…) grows past 7 files, group them into subfolders by category. Exception: "inventories", whose files are homogeneous by nature (e.g. `lib/clients/`).

❌ No-go

```
lib/
├── dateOf.ts
├── formatDistance.ts
├── formatFileSize.ts
├── fileCheck.ts
├── fileExport.ts
├── upload.ts
├── slugify.ts
├── emailMatches.ts
└── … 30 more
```

✅ Go

```
lib/
├── dates/      dateOf.ts, formatDistance.ts
├── files/      fileCheck.ts, fileExport.ts, formatFileSize.ts, upload.ts
├── strings/    slugify.ts, emailMatches.ts
└── clients/    ← inventory, no limit
```

- A file that outgrows 200 lines (6.5) becomes a folder of the same name (`db.ts` → `db/`). A helper next to an existing `utils.ts` makes it a `utils/` folder, not a new sibling file.
- Under `backend/src/api/<resource>/`, only route folders sit at the root: anything else goes in its `utils/`.

### 3.4 Prefer a consistent structure over factorisation

Unless code is shared (UI components, API hooks, clients…), group it first by **where it is first used** (a page or tab of the app, a route or router), then by **what it does** (a redirect, a message display…). Inside a folder, the same kind of code always lands in the same file:

- `types.ts`: pure types
- `constants.ts`: constants and parameters
- `schemas.ts`: zod schemas
- `utils.ts`: the other helpers

A reader who knows one folder then knows them all. Keep that predictability over merging look-alike code from different places into one shared helper.

❌ No-go

```
pages/Admin/NewContract/
├── index.tsx
├── schema.ts          ← the zod schema, plus isCoverable, toFormSite, SECTIONS…
└── helpers/format.ts  ← one more home for the same kind of code
```

✅ Go

```
pages/Admin/NewContract/
├── index.tsx
├── ContractForm.tsx
├── constants.ts       ← SECTIONS
├── schemas.ts         ← contractFormSchema
├── types.ts           ← ContractFormValues
└── utils.ts           ← isCoverable, toFormSite
```

---

## 4. Backend

### 4.1 Atomic operations over check-then-act

When a check gates a write, express both in a single statement and branch on its result. A separate read leaves a gap in which another request can slip in (TOCTOU).

- Uniqueness: `INSERT … ON CONFLICT DO NOTHING RETURNING`. No row back means the conflict won: return 409.
- Conditional update: put the precondition in the `WHERE` and check the affected-row count.
- Let DB constraints (unique, FK, check) be the source of truth rather than re-validating in application code.

❌ No-go

```ts
const existing = await db.selectFrom('site').select('id').where('pdl', '=', pdl).executeTakeFirst()
if (existing !== undefined) {
  return { status: 409, body: { message: 'PDL already used' } }
}

const site = await db.insertInto('site').values({ pdl, name }).returningAll().executeTakeFirstOrThrow()
```

✅ Go

```ts
const site = await db
  .insertInto('site')
  .values({ pdl, name })
  .onConflict(oc => oc.column('pdl').doNothing())
  .returningAll()
  .executeTakeFirst()

if (site === undefined) {
  return { status: 409, body: { message: 'PDL already used' } }
}
```

### 4.2 Lock only when needed, in the weakest mode

First try to do without a lock (see 4.1). An `UPDATE` or `DELETE` that finds its row locked waits, then re-checks its `WHERE` on the committed row. A precondition in the `WHERE` is enough. Lock a row explicitly only when a transaction must read its latest state before writing, or must serialize writers across several statements (such as an overlap check followed by an insert). Comment why the lock exists.

Then take the weakest mode that blocks the writers you must exclude:

- `FOR NO KEY UPDATE` by default. It serializes the writers of the row. It still lets other transactions insert rows that reference it, because their foreign key checks take `FOR KEY SHARE`.
- `FOR UPDATE` only when the transaction then deletes the row or changes a key column (primary key or unique column). That write takes `FOR UPDATE` anyway, so taking it up front changes nothing.
- `FOR SHARE` or `FOR KEY SHARE` only for a guard that never writes the row afterwards. Two holders of a shared lock that both try to write next deadlock.

❌ No-go

```ts
// Requests of one organization are created one at a time.
await trx.selectFrom('organization').where('id', '=', organizationId).select('id').forUpdate().execute()
```

> Adding a site or a member to that organization waits for the lock, though no request creation touches either.

✅ Go

```ts
// Requests of one organization are created one at a time.
await trx.selectFrom('organization').where('id', '=', organizationId).select('id').forNoKeyUpdate().execute()
```

### 4.3 A deleted user leaves no personal data behind (GDPR)

When a user account is deleted, every piece of data about that person goes with it. The person's own rows are deleted. A row that other people still need, such as a request, a message or a notification, keeps its content but loses its link to the person: their id is set to null, their name becomes `Utilisateur supprimé`, and their email is erased.

A new column, or a new notification payload, that stores a user's id, name or email must therefore choose one of two paths:

- its foreign key on `user` cascades the delete, or
- it is anonymised by the `anonymise_deleted_user` trigger, extended in the same migration (see [backend/CLAUDE.md](backend/CLAUDE.md)).

Store the user's id next to any name or email you copy from them. Without it, nothing can later tell whose name it was.

❌ No-go

```ts
// The author's name is copied, but not who they are: the trigger cannot find this row.
data: {
  authorName: user.name
}
```

✅ Go

```ts
data: { authorId: user.id, authorName: user.name }
```

---

## 5. Frontend

### 5.1 Combine existing UI components, style through variants

Build screens from `components/ui`. Create a new UI component only when no combination of existing ones does the job. Don't override styles with `className`: if a style is missing, add a variant.

❌ No-go

```tsx
<p className="text-xs text-red-600">{error}</p>
<button className="rounded-md border px-3 py-1 hover:bg-gray-100">Export</button>
```

✅ Go

```tsx
<Paragraph variant="destructive" size="xs">{error}</Paragraph>
<Button variant="outline" size="sm">Export</Button>
```

### 5.2 Composition over conditional behaviour

Don't multiply props or context hooks to change what a component does. Each boolean flag, and each `useIsAdmin()` or `useFeatureFlag()` read inside a component to branch its behaviour, adds a hidden code path to every place the component is used. Pass content in instead (`children`, `ReactNode` props), and let the caller decide. If a component still becomes too complex, **duplicate it** where it's used and share only the lower-level pieces.

❌ No-go

```tsx
;<SiteCard site={site} showContract showConsumption={isAdmin} compact={isMobile} withActions />

const SiteCard = ({ site }: { site: Site }) => {
  const isAdmin = useIsAdmin()
  const { isImpersonating } = useImpersonation()
  return <Card>{isAdmin && !isImpersonating ? <AdminSiteHeader site={site} /> : <SiteHeader site={site} />}…</Card>
}
```

✅ Go

```tsx
<SiteCard site={site} actions={<EditSiteButton siteId={site.id} />}>
  <ContractSummary contract={contract} />
  {isAdmin && <ConsumptionSummary siteId={site.id} />}
</SiteCard>
```

### 5.3 Forms reuse contract schemas, until they don't

Start from the ts-rest contract's zod schema (`pick`, `extend`). If the form's shape genuinely differs (split fields, wizard step, UI-only state), write a dedicated form schema and map it to the contract body on submit, rather than bending either one.

A form schema is a constant: no `build…Schema(context)` factory, no getters. What a rule needs from outside (today's date, a value the user can't edit) enters the form as a non-editable default value, and a `refine` on the form values checks it.

❌ No-go

```ts
// copy-pasted from the contract, will drift
const siteFormSchema = z.object({ name: z.string().min(1), pdl: z.string().length(14) })
```

✅ Go

```ts
const siteFormSchema = createSiteBodySchema.pick({ name: true, pdl: true })

// shape differs: own schema, explicit mapping
const periodFormSchema = z.object({ range: z.object({ from: z.date(), to: z.date() }) })
const toBody = ({ range }: PeriodForm) => ({ from: dateOf(range.from, timezone), to: dateOf(range.to, timezone) })
```

### 5.4 Write mutations into the cache, invalidate only on a 4XX

A successful mutation writes what it changed into every cached read that shows it: `setQueryData` on the reads that hold it, `removeQueries` on a read that no longer exists. The screen updates at once, with no refetch. Invalidate only when the server answers a 4XX: the cache disagreed with the server, so it is re-read.

The command owns this, and its toasts too: it writes the cache, then shows its toast, then calls the caller's own callback. The page passes only UI effects (closing a dialog, resetting a form).

❌ No-go

```ts
useMutation({ onSuccess: () => tsrQueryClient.invalidateQueries({ queryKey: organizationQueryKey(organizationId) }) })
```

✅ Go

```ts
export const useUpdateSite = ({ onSuccess, onError, ...options }: RouteCommandOptions<typeof route> = {}) =>
  useMutation({
    ...options,
    mutationFn: (request: ApiRouteRequest<typeof route>) => fetchApiRoute(route, request),
    onSuccess: (response, ...rest) => {
      cacheSite(response.body)
      toast.success('Site enregistré.')

      return onSuccess?.(response, ...rest)
    },
    onError: (error, variables, ...rest) => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        void invalidateSiteReads(variables.params.siteId)
      }
      toast.error(errorMessage(error))

      return onError?.(error, variables, ...rest)
    },
  })
```

---

### 5.5 Format through react-intl, not the `Intl` API

Numbers, dates and percentages shown in the UI go through react-intl (`<FormattedNumber>`, `<FormattedDate>`, or `useIntl()` where a string is needed, the shared `intl` from `~/lib/intl` in a helper outside a component), so they follow the app's locale and stay consistent across screens. Reach for `Intl` directly only outside React, such as a generated file.

❌ No-go

```tsx
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })
<span>{percent.format(ratio)}</span>
```

✅ Go

```tsx
<FormattedNumber value={ratio} style="percent" maximumFractionDigits={0} />
```

## 6. Keep the codebase light

### 6.1 The best code is the code that doesn't exist

Challenge the spec when a feature costs a lot of code for little value (typically: wizards, custom pickers, bespoke animations). Propose the cheaper version first.

❌ No-go

> 4-step wizard with its own state machine and stepper to create a site with 5 fields.

✅ Go

> One form with 5 fields, sections if needed. Ship, then see if users ask for more.

### 6.2 Don't reinvent the wheel

Order of preference: **native** (`Array`, `URL`, `structuredClone`…) → **library** (date-fns, zod, react-intl…) → **custom code** only if nothing else fits. Adding a library to replace 10 lines of custom code is fine. In the frontend, format numbers and dates with react-intl (see 5.5).

❌ No-go

```ts
const formatEuros = (n: number) =>
  n
    .toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €'
const addMonths = (date: Date, n: number) => {
  const d = new Date(date)
  d.setMonth(d.getMonth() + n)
  return d
}
```

✅ Go

```tsx
import { addMonths } from 'date-fns'

;<FormattedNumber value={n} style="currency" currency="EUR" />
```

### 6.3 Test logic, not declarations

Unit-test deep logic (calculations, parsing, edge cases). Don't write tautological tests that restate a zod schema, a SQL query, a constant or a library's behaviour.

A unit test never waits on real time: retries, throttles and timeouts run under `vi.useFakeTimers()`. Real delays make the suite slow, and flaky once parallel sessions load the machine.

❌ No-go

```ts
it('rejects empty name', () => expect(siteFormSchema.safeParse({ name: '' }).success).toBe(false))
it('has 12 months', () => expect(MONTHS).toHaveLength(12))
```

✅ Go

```ts
it('prorates the subscription when the contract starts mid-month', () =>
  expect(computeSubscriptionCost({ monthlyPrice: 31, from: '2026-01-17', to: '2026-02-01' })).toBe(15))
```

### 6.4 Automate the standards

An automated check is cheap and never forgets. When a rule here can be enforced by `tsconfig`, an ESLint rule, knip or another tool, enforce it there and keep the prose for what can't be automated.

❌ No-go

> Reviewer comment, for the tenth time: "please don't use `as` here".

✅ Go

```js
// eslint.config.js
'@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
'@typescript-eslint/no-non-null-assertion': 'error',
```

### 6.5 Watch the signs of bloat

These are alarms, not hard limits: when one trips, look for a split before adding more. In a file or component you touch, an alarm that already tripped on `main` still counts: split it as part of the change.

- A component or function over **100 lines**: extract sub-functions or sub-components. An exhaustive `switch` is the exception: disable `max-lines-per-function` on it rather than splitting its cases.
- A component calling more than **5 hooks**: some of them likely belong lower in the tree, in the child that uses them.
- A file over **200 lines**: split it by what each part does (see 3.4).

❌ No-go

```tsx
const NewContract = () => {
  // 3 queries, 3 mutations, useForm, 4 useState, 2 useEffect…
  // then 400 lines of sections, submit logic and buttons
}
```

✅ Go

```tsx
const NewContract = () => {
  const { data, isPending } = useAdminOrganization(organizationId)
  …
  return <ContractForm organizationId={organizationId} … />
}
// ContractForm owns the form hooks, each SectionCard its own fields.
```

### 6.6 No lonely helpers

A helper called from one place, whose body is as short as its call, is indirection: the reader jumps to another file to learn what one line does. Inline it, with a comment if the line needs one. Extract a single-use function only when it earns its name: it flattens nesting (2.1), splits a function or file that is too long (6.5), or gives a non-obvious block a name that reads faster than the code. A helper inlined from its last caller goes too.

❌ No-go

```ts
// utils.ts
export const getSiteNames = (sites: Site[]): string[] => sites.map(({ name }) => name)

// SiteList.tsx, its only caller
const siteNames = getSiteNames(sites)
```

✅ Go

```ts
// SiteList.tsx
const siteNames = sites.map(({ name }) => name)
```
