/**
 * @aiPurpose Show the canvas component name and open its note on click.
 */
export function LayoutComponentName({
  label,
  className,
  hasNote,
  onOpen,
}: {
  label: string;
  className: string;
  hasNote: boolean;
  onOpen?: () => void;
}) {
  if (!onOpen) return <span className={className}>{label}</span>;
  return (
    <button
      type="button"
      className={className}
      data-layout-component-name
      aria-label={`${label}：${hasNote ? "编辑批注" : "添加批注"}`}
      title={`点击${hasNote ? "编辑" : "添加"}批注`}
      onMouseDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={onOpen}
    >
      {label}
    </button>
  );
}
