// Thumbs is the small picture strip shown beside a quoted or pending reply.
export default function Thumbs({ urls }: { urls?: string[] }) {
  if (!urls?.length) return null;
  return (
    <span className="flex shrink-0 gap-1">
      {urls.slice(0, 3).map((url) => (
        <img key={url} src={url} alt="" className="h-9 w-9 rounded object-cover" />
      ))}
    </span>
  );
}
