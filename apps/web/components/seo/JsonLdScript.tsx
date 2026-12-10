/**
 * Injects JSON-LD structured data as <script type="application/ld+json"> tags.
 * Server-component compatible — no client JS required.
 * Per AD-49: structured data lives in <script> tags in the page body,
 * not in Next.js metadata API (which doesn't support JSON-LD injection).
 */
export function serializeJsonLd(schema: object): string {
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

export function JsonLdScript({ schema }: { schema: object | object[] }) {
  const schemas = Array.isArray(schema) ? schema : [schema];
  return (
    <>
      {schemas.map((s, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(s) }}
        />
      ))}
    </>
  );
}
