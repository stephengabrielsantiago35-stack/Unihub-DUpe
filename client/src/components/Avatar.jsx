export default function Avatar({ user, className = "avatar", imageClassName }) {
  const initials = (user?.name || "U")
    .split(" ")
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className={className}>
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={`${user.name || "User"}'s profile`}
          className={imageClassName}
        />
      ) : (
        initials
      )}
    </div>
  );
}
