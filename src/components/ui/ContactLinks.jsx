export function EmailLink({ className, site }) {
  const address = site.email;
  return address ? <a className={className} href={`mailto:${address}`}>{address}</a> : null;
}

export function ProfileLink({ profile, showArrow = false }) {
  const { name, url } = profile;
  return url ? (
    <a href={url}>
      {name}{showArrow && <span aria-hidden="true">↗</span>}
    </a>
  ) : (
    <span>{name}</span>
  );
}
