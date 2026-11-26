/** 읽기 전용 별점. 채운 폭으로 0.5점을 표시하고, 색만으로 전달하지 않도록 숫자를 함께 쓴다 */
export function StarRating({
  value,
  size = 'sm',
}: {
  value: number;
  size?: 'sm' | 'lg';
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 ${size === 'lg' ? 'text-2xl' : 'text-sm'}`}
      aria-label={`평점 ${value.toFixed(1)}점 (5점 만점)`}
    >
      <span
        aria-hidden="true"
        className="relative tracking-tight text-muted-foreground/30"
      >
        ★★★★★
        <span
          className="absolute inset-y-0 left-0 overflow-hidden text-amber-500"
          style={{ width: `${(value / 5) * 100}%` }}
        >
          ★★★★★
        </span>
      </span>
      <span className="font-semibold">{value.toFixed(1)}</span>
    </span>
  );
}
