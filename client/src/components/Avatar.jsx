import { useEffect, useState } from "react";

export default function Avatar({ user, className = "avatar", imageClassName }) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [user?.avatarUrl]);
  const initials = (user?.name || "U")
    .split(" ")
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className={className}>
      {user?.avatarUrl && !imageFailed ? (
        <img
          src={user.avatarUrl}
          alt={`${user.name || "User"}'s profile`}
          className={imageClassName}
          onError={() => setImageFailed(true)}
        />
      ) : (
        initials
      )}
    </div>
  );
}
