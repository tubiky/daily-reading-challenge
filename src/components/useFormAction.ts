"use client";
import { startTransition, useActionState, type FormEvent } from "react";

// React 19 clears a <form action={...}> after every submit, so a student who
// mistypes one field would lose everything. Submitting through onSubmit keeps
// what they typed while still using the server action + pending state.
export function useFormAction<S>(fn: (prev: S, f: FormData) => Promise<S>, init: S) {
  const [state, dispatch, pending] = useActionState<S, FormData>(
    fn as (prev: Awaited<S>, f: FormData) => Promise<S>,
    init as Awaited<S>,
  );
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}
