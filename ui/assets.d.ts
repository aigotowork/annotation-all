/** @aiPurpose Declare stylesheet contracts provided by the build and Storybook loaders. */
declare module "*.scss" {
  const classes: Record<string, string>;
  export const css: string;
  export default classes;
}
declare module "*.css";
declare module "*?inline" {
  const css: string;
  export default css;
}
