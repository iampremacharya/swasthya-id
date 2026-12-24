import { useId } from 'react';

// Abstract contours for the brand surface. The lines do not represent clinical data.
export default function CareArtwork() {
  const id = useId().replace(/:/g, '');
  return <svg className="care-artwork" viewBox="0 0 420 300" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={id + '-line'} x1="40" y1="30" x2="390" y2="270" gradientUnits="userSpaceOnUse">
        <stop stopColor="#b5f1dd" stopOpacity=".15"/><stop offset=".5" stopColor="#b5f1dd" stopOpacity=".85"/><stop offset="1" stopColor="#76d9d2" stopOpacity=".2"/>
      </linearGradient>
      <radialGradient id={id + '-glow'}><stop stopColor="#5bcbb4" stopOpacity=".35"/><stop offset="1" stopColor="#5bcbb4" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="235" cy="150" rx="185" ry="135" fill={'url(#' + id + '-glow)'}/>
    {Array.from({ length: 12 }, (_, index) => <path key={index}
      d={'M ' + (20 + index * 9) + ' 290 C ' + (-35 + index * 13) + ' 160, ' + (100 + index * 8) + ' 9, 226 ' + (18 + index * 9) + ' S ' + (421 - index * 6) + ' ' + (103 + index * 7) + ', ' + (408 - index * 9) + ' 290'}
      stroke={'url(#' + id + '-line)'} strokeWidth="1.4"/>)}
    <circle cx="241" cy="112" r="5" fill="#b5f1dd"/>
  </svg>;
}
