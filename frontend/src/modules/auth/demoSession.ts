export let demoMode =
  import.meta.env.DEV && sessionStorage.getItem('taskflow-demo') === 'true';
export function setDemoMode(enabled: boolean) {
  demoMode = import.meta.env.DEV && enabled;
  if (demoMode) sessionStorage.setItem('taskflow-demo', 'true');
  else sessionStorage.removeItem('taskflow-demo');
}
