"use client";

import Container from "@/components/layout/Container";

export default function PortfolioError({ retry }) {
  return <main id="main-content" tabIndex={-1}>
    <Container>
      <h1>Page temporarily unavailable</h1>
      <p>We couldn’t load this page. Please try again.</p>
      <button type="button" onClick={retry}>Try again</button>
    </Container>
  </main>;
}
