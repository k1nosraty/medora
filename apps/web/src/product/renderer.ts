import { Component, createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

class FeatureErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  override componentDidCatch() {
    console.warn("medora_ui_boundary_caught");
  }
  override render() {
    if (this.state.hasError) {
      return createElement(
        "div",
        { role: "alert", className: "quiet", style: { padding: "0.75rem" } },
        createElement(
          "button",
          {
            type: "button",
            className: "secondary",
            onClick: () => this.setState({ hasError: false }),
          },
          document.documentElement.lang === "en"
            ? "Something went wrong. Tap to retry."
            : "خطایی رخ داد. برای تلاش دوباره بزنید.",
        ),
      );
    }
    return this.props.children;
  }
}

const roots = new WeakMap<HTMLElement, Root>();
export function paintFeature(host: HTMLElement, view: ReactNode) {
  const root = roots.get(host) ?? createRoot(host);
  roots.set(host, root);
  flushSync(() => root.render(createElement(FeatureErrorBoundary, null, view)));
}

export function clearFeature(host: HTMLElement) {
  const root = roots.get(host);
  if (root) {
    root.unmount();
    roots.delete(host);
  }
  host.replaceChildren();
}

export function mountCard(
  attributes: Record<string, string | undefined>,
  view: ReactNode,
) {
  const article = document.createElement("article");
  article.dataset.reactCard = "";
  for (const [key, value] of Object.entries(attributes))
    if (value !== undefined)
      article.setAttribute(key === "className" ? "class" : key, value);
  paintFeature(article, view);
  return article;
}

export function disposeCards(host: HTMLElement) {
  for (const card of host.querySelectorAll<HTMLElement>(
    "[data-react-card], [data-react-dose]",
  ))
    clearFeature(card);
}
