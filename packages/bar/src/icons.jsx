// Hairline icons on a 16px grid: square caps and mitred joins, to sit with
// the kit's sharp corners. Each is 1em, so it follows the label's size.
const Icon = ({ children, ...rest }) => (
  <svg
    viewBox="0 0 16 16"
    width="1em"
    height="1em"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="square"
    strokeLinejoin="miter"
    aria-hidden="true"
    focusable="false"
    {...rest}
  >
    {children}
  </svg>
);

export const PencilIcon = () => (
  <Icon>
    <path d="M2.5 13.5v-2.6l8-8 2.6 2.6-8 8z" />
    <path d="M8.9 4.5l2.6 2.6" />
  </Icon>
);
export const TargetIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="3.5" />
    <path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3" />
  </Icon>
);
export const PhotoIcon = () => (
  <Icon>
    <path d="M2 3.5h12v9H2z" />
    <path d="M2 10.5l3.5-3.5 3 3 2-2 3.5 3.5" />
  </Icon>
);
export const ChevronLeftIcon = () => (
  <Icon>
    <path d="M10 3L5 8l5 5" />
  </Icon>
);
export const ChevronRightIcon = () => (
  <Icon>
    <path d="M6 3l5 5-5 5" />
  </Icon>
);
export const ChevronDownIcon = () => (
  <Icon>
    <path d="M3 6l5 5 5-5" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
  </Icon>
);
export const ArrowRightIcon = () => (
  <Icon>
    <path d="M2 8h11M9 4l4 4-4 4" />
  </Icon>
);
export const CheckIcon = () => (
  <Icon>
    <path d="M2.5 8.5l3.5 3.500 7.500-8" />
  </Icon>
);
export const DrawIcon = () => (
  <Icon>
    <path d="M1.5 11.5c1.5-3 3-4.5 4.5-3s1 3 2.5 3 2.5-4 3.5-5.5 2-1.5 2.5-1" />
    <path d="M10.5 13.5h4" />
  </Icon>
);
export const PenIcon = () => (
  <Icon>
    <path d="M3 13l1-3.5 7-7 2.5 2.5-7 7z" />
    <path d="M3 13l2.5-1" />
  </Icon>
);
export const HighlighterIcon = () => (
  <Icon>
    <path d="M5 11l-1.5 3h4L9 12.5" />
    <path d="M4.5 9.5l6-7 3 3-7 6z" />
  </Icon>
);
export const EraserIcon = () => (
  <Icon>
    <path d="M6 13.5l-3.5-3.5 7-7 5 5-5.5 5.5z" />
    <path d="M5.5 6.5l5 5M6 13.5h8" />
  </Icon>
);
export const UndoIcon = () => (
  <Icon>
    <path d="M5 3.5L2 6.5l3 3" />
    <path d="M2 6.5h7.5a3.5 3.5 0 010 7H6" />
  </Icon>
);
export const RedoIcon = () => (
  <Icon>
    <path d="M11 3.5l3 3-3 3" />
    <path d="M14 6.5H6.5a3.5 3.5 0 000 7H10" />
  </Icon>
);
export const ClearIcon = () => (
  <Icon>
    <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" />
  </Icon>
);
