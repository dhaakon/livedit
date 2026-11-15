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
