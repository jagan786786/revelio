/**
 * Next.js runs this before the app starts, so errors while it loads are caught too. What React
 * catches while drawing a page arrives through the error pages (components/shared/error-fallback).
 */
import { reportError } from "@/lib/report-error";

window.addEventListener("error", (event) => reportError(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
