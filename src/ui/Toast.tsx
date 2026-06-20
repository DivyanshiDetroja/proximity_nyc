interface Props {
  html: string;
  visible: boolean;
}

export default function Toast({ html, visible }: Props) {
  return (
    <div
      className={`toast${visible ? ' show' : ''}`}
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
