import { fullName, initials } from '../../utils/format';

export default function Avatar({ user, name, size }) {
  const displayName = name || (user ? fullName(user) : '');
  const photoUrl = user?.avatar?.url || '';
  const dimension = size ? { width: size, height: size } : undefined;

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={displayName || 'User avatar'}
        className="avatar avatar-photo"
        style={{
          ...dimension,
          borderRadius: '50%',
          objectFit: 'cover',
        }}
      />
    );
  }

  return (
    <div className="avatar" style={size ? { width: size, height: size, fontSize: size / 2.6 } : undefined}>
      {initials(displayName)}
    </div>
  );
}
