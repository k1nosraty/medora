import { Component, createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

class FeatureErrorBoundary extends Component<
  { host: HTMLElement; children?: ReactNode },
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
      const english = document.documentElement.lang === "en";
      const dialog =
        this.props.host instanceof HTMLDialogElement
          ? this.props.host
          : this.props.host.closest("dialog");
      return createElement(
        "div",
        { role: "alert", className: "ui-boundary-card" },
        createElement(
          "p",
          { className: "ui-boundary-title" },
          english ? "Something went wrong." : "مشکلی در نمایش این بخش پیش آمد.",
        ),
        createElement(
          "div",
          { className: "ui-boundary-actions" },
          createElement(
            "button",
            {
              type: "button",
              className: "primary-action",
              onClick: () => this.setState({ hasError: false }),
            },
            english ? "Try again" : "تلاش دوباره",
          ),
          dialog &&
            createElement(
              "button",
              {
                type: "button",
                className: "secondary",
                onClick: () => dialog.close(),
              },
              english ? "Close" : "بستن و بازگشت",
            ),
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
  flushSync(() =>
    root.render(createElement(FeatureErrorBoundary, { host }, view)),
  );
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
