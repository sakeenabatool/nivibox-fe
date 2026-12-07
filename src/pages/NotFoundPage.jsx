import { Link } from "react-router-dom";
import Icon from "../components/Icon";

export default function NotFoundPage() {
    return (
        <div className="page">
            <h1>Page not found</h1>
            <p><Link to="/" className="icon-link"><Icon name="feed" />Go to the feed</Link></p>
        </div>
    );
}
