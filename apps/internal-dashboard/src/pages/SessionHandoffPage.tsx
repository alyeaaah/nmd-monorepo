import { Navigate } from "react-router-dom";

/**
 * Legacy entry point: older public-site builds redirected here with an
 * encrypted token in `?session=`. Sessions now arrive as an HttpOnly cookie
 * set by the API, so anything in the query string is ignored (and dropped
 * from the URL/history by the replace navigation).
 */
export function SessionHandoffPage() {
  return <Navigate to="/" replace />;
}
