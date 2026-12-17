export default function Button({ variant = '', size = '', className = '', type = 'button', ...props }) {
  const classes = ['ls-btn', variant, size, className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...props} />;
}
