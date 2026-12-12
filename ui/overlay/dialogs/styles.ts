/** @aiPurpose Assemble the shared dialog styles for the extension's ShadowRoot. */
import { designSystemCss } from "../../design-system";
import { css } from "./styles.module.scss";

export const dialogsCss = designSystemCss + "\n" + css;
