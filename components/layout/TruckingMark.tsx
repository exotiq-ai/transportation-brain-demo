/** Shared geometry for the navigation mark and home-screen icons. */
export function TruckingMark({
  size,
  className,
  fill = "currentColor",
}: {
  size?: number;
  className?: string;
  fill?: string;
}) {
  return (
    <svg aria-hidden viewBox="0 0 34 34" width={size} height={size} className={className} fill={fill}>
      <path d="M1 7a3 3 0 0 1 3-3h27l-4 7H9L5 18H1z" />
      <path d="M10.7 13.5h15L21.9 20h-7.4l-5.6 10H1.3z" />
      <path d="M16.5 22.5h4L16.2 30h-4z" opacity=".56" />
    </svg>
  );
}
