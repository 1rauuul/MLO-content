import Link from "next/link";

export function TopicContentLink({
  topicId,
  topicTitle,
  classId,
}: {
  topicId: string;
  topicTitle: string;
  classId: string;
}) {
  return (
    <Link
      href={`/contenido-extra?classId=${encodeURIComponent(classId)}&topicId=${encodeURIComponent(topicId)}`}
      className="btn btn-primary btn-sm"
      aria-label={`Agregar contenido al subtema ${topicTitle}`}
    >
      Agregar contenido
    </Link>
  );
}
