// Client-safe constants for the Important Resources module. Deliberately
// NOT in lib/db.ts - that file imports "pg" (the Node Postgres driver),
// which bundles fine in a Server Component or API route but breaks a
// Client Component build (pg pulls in Node-only modules like "net"/"tls"
// that don't exist in a browser). Every lib/db.ts export a Client
// Component needs must be a TYPE (stripped at compile time via `import
// type`, never bundled for real) - a runtime value like this array has to
// live somewhere pg-free instead. See ResourceForm.tsx /
// ImportantResourcesClient.tsx for where this is actually used.

export const IMPORTANT_RESOURCE_CATEGORIES = [
  "Website",
  "Documentation",
  "API",
  "Tool",
  "AI Resource",
  "PAAS",
  "SAAS",
  "IAAS",
  "Serverless",
] as const;
