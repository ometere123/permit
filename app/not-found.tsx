import Link from "next/link";

export default function NotFound() {
  return (
    <div className="notice-page">
      <h1>No such counter.</h1>
      <p>This page is not on file.</p>
      <Link className="button button-primary" href="/">
        Back to the lamp
      </Link>
    </div>
  );
}
