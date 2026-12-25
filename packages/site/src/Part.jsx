import { createContext, useContext } from 'react';
import { Reveal } from '@dhaakon/motion/react';
import { partLook, sectionLook } from './look.js';
import { isHidden, TEXTS, TITLES, twoLines } from './page.js';

export const Page = createContext(null);
export const usePage = () => useContext(Page);

/**
 * One changeable part of the page. The edit bar finds it by its data-edit-id
 * when someone points at it or draws on it, and a change to it is looked up here.
 * `raw` parts have worked their own words out already.
 */
export function Part({ id, as: Tag = 'div', className = '', style, raw = false, children, ...rest }) {
  const { doc } = usePage();
  if (isHidden(doc, id)) return null;
  return (
    <Tag data-edit-id={id} className={`part ${className}`} style={{ ...style, ...partLook(doc, id) }} {...rest}>
      {raw ? children : doc.parts[id]?.text ?? children ?? TEXTS[id]}
    </Tag>
  );
}

const HIDDEN_BELOW = { y: 26, opacity: 0 };

/** A whole section: it can be moved, taken out and given a colour of its own. */
export function Section({ id, className = '', children }) {
  const { doc } = usePage();
  if (isHidden(doc, id)) return null;
  const { style, theme = '', tint } = sectionLook(doc, id);
  return (
    <section data-edit-id={id} id={id} aria-labelledby={`${id}-title`} className={`section ${theme ? className.replace('dhk-dark', '') : className} ${theme}`} data-tint={tint || undefined} style={style}>
      <Reveal className="section__in" from={HIDDEN_BELOW} amount={0.06} once>{children}</Reveal>
    </section>
  );
}

export function Title({ id }) {
  const { doc } = usePage();
  const said = doc.parts[id]?.text;
  const [first, second] = said ? twoLines(said) : TITLES[id];
  return (
    <Part raw id={id} as="h2" className={`title ${doc.parts[id]?.face ? 'is-set' : ''}`}>
      <span id={id}>{first}{second && <> <em>{second}</em></>}</span>
    </Part>
  );
}
