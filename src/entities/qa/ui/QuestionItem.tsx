'use client';

import { Check, MessageSquare, MessageSquareMore, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { memo, useId, useState } from 'react';

import { useAnswerQuestionMutation, useVoteQuestionHelpfulMutation } from '../hooks';
import { answerCreateInputSchema, isQAValidationKey, type Question } from '../types';

import { LoginPrompt } from '@/components/login-prompt';
import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { PADDED_SHORT_DATE, useFormat } from '@/shared/i18n/use-format';
import { GuardedButton } from '@/shared/ui/GuardedButton';

interface QuestionItemProps {
  question: Question;
  canAnswer?: boolean;
}

function QuestionStatusBadge({ status }: { status: Question['status'] }) {
  const t = useTranslations('product.qa.item.status');
  if (status === 'answered') {
    return (
      <span className="inline-flex items-center rounded-full border border-success-line bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
        <Check className="mr-1 h-3 w-3" aria-hidden="true" />
        {t('answered')}
      </span>
    );
  }

  const label = status === 'pending' ? t('pending') : t('rejected');
  const styles =
    status === 'pending'
      ? 'border-warning-line bg-warning-soft text-warning'
      : 'border-destructive/40 bg-destructive/10 text-destructive';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        styles,
      )}
    >
      {label}
    </span>
  );
}

function AnswerForm({ question }: { question: Question }) {
  const t = useTranslations('product.qa.item');
  const tv = useTranslations('product.qa.validation');
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const { mutate, isPending } = useAnswerQuestionMutation(question);

  const submit = () => {
    const parsed = answerCreateInputSchema.safeParse({ answer: text });
    if (!parsed.success) {
      const key = parsed.error.issues[0]?.message;
      setError(isQAValidationKey(key) ? tv(key) : key);
      return;
    }
    setError(undefined);
    // On success the item re-renders as answered, which unmounts this form.
    mutate(parsed.data);
  };

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="w-full justify-start gap-2"
      >
        <MessageSquareMore className="h-4 w-4" aria-hidden="true" />
        {t('answerThis')}
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t('answerPlaceholder')}
        aria-label={t('answerThis')}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        maxLength={1000}
        rows={3}
        disabled={isPending}
        className="min-h-[80px]"
      />
      {error ? (
        <p id={`${fieldId}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <GuardedButton
          size="sm"
          onClick={submit}
          isLoading={isPending}
          loadingLabel={t('submitting')}
        >
          {t('submitAnswer')}
        </GuardedButton>
        <Button variant="ghost" size="sm" disabled={isPending} onClick={() => setOpen(false)}>
          {t('cancel')}
        </Button>
      </div>
    </div>
  );
}

export const QuestionItem = memo(function QuestionItem({
  question,
  canAnswer = false,
}: QuestionItemProps) {
  const t = useTranslations('product.qa.item');
  const fmt = useFormat();
  const { user, isAuthenticated } = useAuth();
  const { mutate: vote, isPending: votePending } = useVoteQuestionHelpfulMutation(question);
  const [loginOpen, setLoginOpen] = useState(false);
  const helpfulActive = question.myVote === 'up';

  const handleHelpfulToggle = () => {
    if (!isAuthenticated) {
      setLoginOpen(true);
      return;
    }
    vote(helpfulActive ? 'clear' : 'up');
  };

  const isOwn = Boolean(user && question.authorId === user.id);

  return (
    <article
      className="space-y-4 rounded-lg border border-border/60 bg-background/30 p-4 shadow-sm"
      data-testid="question-item"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {isOwn ? t('you') : (question.authorName ?? t('customer'))}
          </p>
          <p className="text-xs text-muted-foreground">
            {fmt.date(question.createdAt, PADDED_SHORT_DATE)}
          </p>
        </div>
        <QuestionStatusBadge status={question.status} />
      </header>

      <div className="flex items-start gap-3">
        <MessageSquare
          className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <p className="min-w-0 flex-1 break-words text-sm leading-relaxed text-foreground">
          {question.question}
        </p>
      </div>

      {question.answer && (
        <div className="space-y-2 rounded-lg border border-primary/10 bg-primary/5 p-4">
          <div className="flex items-center gap-2 text-xs text-primary">
            <Check className="h-3 w-3" aria-hidden="true" />
            <span>{t('answeredBy', { name: question.answeredByName ?? t('admin') })}</span>
            {question.answeredAt && (
              <>
                <span aria-hidden="true">•</span>
                <span>{fmt.relative(question.answeredAt)}</span>
              </>
            )}
          </div>
          <p className="break-words text-sm leading-relaxed text-foreground">{question.answer}</p>
        </div>
      )}

      {canAnswer && question.status !== 'answered' && (
        <div className="border-t border-border/60 pt-4">
          <AnswerForm question={question} />
        </div>
      )}

      <div className="flex items-center gap-4 border-t border-border/60 pt-3">
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            'gap-1.5',
            helpfulActive ? 'text-primary' : 'text-muted-foreground hover:text-primary',
          )}
          onClick={handleHelpfulToggle}
          disabled={votePending}
          aria-pressed={helpfulActive}
        >
          <ThumbsUp className={cn('h-4 w-4', helpfulActive && 'fill-current')} aria-hidden="true" />
          {t('helpful')}
          <span className="text-xs text-muted-foreground">({question.helpfulCount})</span>
        </Button>
        <LoginPrompt open={loginOpen} onOpenChange={setLoginOpen} title={t('voteLogin')} />
      </div>
    </article>
  );
});
