import "server-only";

export async function projectRows(client, columns = "*", publishedOnly = false, featuredOnly = false) {
  const rows = [];
  for (;;) {
    const query = client.from("projects").select(columns, { count: "exact" })
      .order("display_order").range(rows.length, rows.length + 99);
    if (featuredOnly) query.eq("is_featured", true);
    if (publishedOnly) query.eq("status", "published");
    const { data, count, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (!data.length || rows.length >= count) return rows;
  }
}
