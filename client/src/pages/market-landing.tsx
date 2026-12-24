import homepage from "./market-home.html?raw";
import "./market-home.css";

export default function MarketLandingPage() {
  // The site build also embeds this repository-owned HTML for readers without JavaScript.
  return <div dangerouslySetInnerHTML={{ __html: homepage }} />;
}
