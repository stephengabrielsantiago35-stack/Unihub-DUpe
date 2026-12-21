export default function AdminBadge({ user, className = "" }) {
  if (!user?.isAdmin && user?.role !== "admin") return null;
  return <span className={`admin-badge ${className}`.trim()} title="UniHub administrator" aria-label="UniHub administrator">Admin</span>;
}
