import { avatarGradient, initials } from '../lib/format';

/** Circular avatar with a colourful gradient generated from the person's name. */
export function Avatar({
  name,
  size = 32,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{ width: size, height: size, background: avatarGradient(name), fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}
