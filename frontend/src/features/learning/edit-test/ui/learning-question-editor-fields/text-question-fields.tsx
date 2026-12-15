'use client'

import { Plus, X } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningQuestion,
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  QUESTION_KIND,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from '@/entities/learning'

type TextQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.TEXT }
>

export function TextQuestionFields({
  question,
  onChange,
}: {
  question: TextQuestion
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  return (
    <fieldset className='space-y-3'>
      <legend className='text-sm font-medium'>
        Accepted answers (up to {MAX_TEXT_ANSWER_ALTERNATIVES}). These are shown
        to learners after submission.
      </legend>
      {question.solution.acceptedAnswers.map((answer, answerIndex) => (
        <div key={answerIndex} className='flex items-start gap-2'>
          <Textarea
            aria-label={`Accepted answer ${answerIndex + 1}`}
            rows={2}
            value={answer}
            onChange={(event) =>
              onChange((current) =>
                current.kind === QUESTION_KIND.TEXT
                  ? {
                      ...current,
                      solution: {
                        acceptedAnswers: current.solution.acceptedAnswers.map(
                          (candidate, index) =>
                            index === answerIndex
                              ? event.target.value
                              : candidate
                        ),
                      },
                    }
                  : current
              )
            }
          />
          <div className='space-y-1'>
            <span
              className='text-muted-foreground text-xs'
              aria-label={`Accepted answer ${answerIndex + 1} character count`}
            >
              {countTextAnswerGraphemes(answer)}/{MAX_TEXT_ANSWER_GRAPHEMES}
            </span>
            {!isPersistableTextAnswer(answer) && (
              <p role='alert' className='text-destructive text-xs'>
                Remove unsupported NUL or invalid Unicode characters.
              </p>
            )}
            {countTextAnswerGraphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES && (
              <p role='alert' className='text-destructive text-xs'>
                Accepted answers are limited to {MAX_TEXT_ANSWER_GRAPHEMES}{' '}
                characters.
              </p>
            )}
          </div>
          <Button
            className='border-destructive/40 text-destructive hover:text-destructive size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Remove accepted answer ${answerIndex + 1}`}
            onClick={() =>
              onChange((current) =>
                current.kind === QUESTION_KIND.TEXT
                  ? {
                      ...current,
                      solution: {
                        acceptedAnswers:
                          current.solution.acceptedAnswers.filter(
                            (_, index) => index !== answerIndex
                          ),
                      },
                    }
                  : current
              )
            }
          >
            <X className='size-4' aria-hidden='true' />
          </Button>
        </div>
      ))}
      <Button
        className='border-dashed'
        type='button'
        size='sm'
        variant='outline'
        disabled={
          question.solution.acceptedAnswers.length >=
          MAX_TEXT_ANSWER_ALTERNATIVES
        }
        onClick={() =>
          onChange((current) =>
            current.kind === QUESTION_KIND.TEXT
              ? {
                  ...current,
                  solution: {
                    acceptedAnswers: [...current.solution.acceptedAnswers, ''],
                  },
                }
              : current
          )
        }
      >
        <Plus className='size-4' aria-hidden='true' />
        Add accepted answer
      </Button>
    </fieldset>
  )
}
