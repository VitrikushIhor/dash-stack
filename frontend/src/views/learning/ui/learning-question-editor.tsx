'use client'

import { Button } from '@/shared/ui/core/button'
import { Checkbox } from '@/shared/ui/core/checkbox'
import { Input } from '@/shared/ui/core/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningQuestion,
  changeQuestionKind,
  documentFromText,
  textFromDocument,
  textFromGapPrompt,
} from '../model/learning-content'
import { removeLearningOption } from '../model/learning-question-editing'
import { moveLearningItem } from '../model/move-learning-item'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'
import { LearningGapsQuestionFields } from './learning-gaps-question-fields'
import { LearningMatchingQuestionFields } from './learning-matching-question-fields'

export function LearningQuestionEditor({
  question,
  index,
  count,
  canDuplicate,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  requestConfirmation,
}: {
  question: LearningQuestion
  index: number
  count: number
  canDuplicate: boolean
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
  onMove: (to: number) => void
  onDuplicate: () => void
  onRemove: () => void
  requestConfirmation: RequestLearningConfirmation
}) {
  const options =
    question.kind === 'SINGLE_CHOICE'
      ? question.options
      : question.kind === 'MULTIPLE_CHOICE'
        ? question.configuration.options
        : []
  const updateOptions = (
    current: LearningQuestion,
    update: (currentOptions: typeof options) => typeof options
  ): LearningQuestion => {
    if (current.kind === 'SINGLE_CHOICE')
      return { ...current, options: update(current.options) }
    if (current.kind === 'MULTIPLE_CHOICE')
      return {
        ...current,
        configuration: { options: update(current.configuration.options) },
      }
    return current
  }
  const remove = () => {
    const hasCorrectAnswer =
      question.kind === 'SINGLE_CHOICE'
        ? question.solution.correctOptionId !== null
        : question.kind === 'MULTIPLE_CHOICE'
          ? question.solution.correctOptionIds.length > 0
          : question.kind === 'TEXT'
            ? question.solution.acceptedAnswers.some(
                (answer) => answer.length > 0
              )
            : question.kind === 'GAPS'
              ? question.solution.gaps.some((gap) =>
                  gap.mode === 'TEXT'
                    ? gap.acceptedAnswers.some((answer) => answer.length > 0)
                    : gap.correctOptionId !== null
                )
              : question.solution.pairs.length > 0
    const promptText =
      question.kind === 'GAPS'
        ? textFromGapPrompt(question.prompt)
        : textFromDocument(question.prompt)
    const populated = Boolean(
      promptText ||
      textFromDocument(question.explanation) ||
      options.some((option) => textFromDocument(option.label)) ||
      (question.kind === 'MATCHING' &&
        [...question.configuration.left, ...question.configuration.right].some(
          (element) => textFromDocument(element.label)
        )) ||
      hasCorrectAnswer ||
      question.kind !== 'SINGLE_CHOICE'
    )
    if (!populated) {
      onRemove()
      return
    }
    requestConfirmation({
      action: 'remove-question',
      title: 'Remove question',
      description:
        'Delete this question, its answer options and correct answer?',
      onConfirm: onRemove,
    })
  }
  const renderOptionFields = (
    option: (typeof options)[number],
    index: number
  ) => (
    <>
      <Input
        className='min-w-40 flex-1'
        aria-label={`Option ${index + 1}`}
        value={textFromDocument(option.label)}
        onChange={(event) =>
          onChange((current) =>
            updateOptions(current, (currentOptions) =>
              currentOptions.map((candidate) =>
                candidate.optionId === option.optionId
                  ? {
                      ...candidate,
                      label: documentFromText(event.target.value),
                    }
                  : candidate
              )
            )
          )
        }
      />
      <Button
        type='button'
        size='sm'
        variant='outline'
        aria-label={`Move option ${index + 1} up`}
        disabled={index === 0}
        onClick={() =>
          onChange((current) =>
            updateOptions(current, (currentOptions) =>
              moveLearningItem(currentOptions, index, index - 1)
            )
          )
        }
      >
        Move up
      </Button>
      <Button
        type='button'
        size='sm'
        variant='outline'
        aria-label={`Move option ${index + 1} down`}
        disabled={index === options.length - 1}
        onClick={() =>
          onChange((current) =>
            updateOptions(current, (currentOptions) =>
              moveLearningItem(currentOptions, index, index + 1)
            )
          )
        }
      >
        Move down
      </Button>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        aria-label={`Remove option ${index + 1}`}
        onClick={() =>
          onChange((current) => removeLearningOption(current, option.optionId))
        }
      >
        Remove
      </Button>
    </>
  )

  return (
    <article className='bg-muted/30 space-y-4 rounded-lg p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-3'>
          <h3 className='font-semibold'>Question {index + 1}</h3>
          <select
            aria-label={`Question ${index + 1} type`}
            className='border-input bg-background h-9 rounded-md border px-2 text-sm'
            value={question.kind}
            onChange={(event) => {
              const kind = event.target.value
              if (
                kind !== 'SINGLE_CHOICE' &&
                kind !== 'MULTIPLE_CHOICE' &&
                kind !== 'TEXT' &&
                kind !== 'GAPS' &&
                kind !== 'MATCHING'
              )
                return
              const hasChoiceContent =
                (question.kind === 'SINGLE_CHOICE' ||
                  question.kind === 'MULTIPLE_CHOICE') &&
                (options.some(
                  (option) => textFromDocument(option.label).length > 0
                ) ||
                  (question.kind === 'SINGLE_CHOICE'
                    ? question.solution.correctOptionId !== null
                    : question.solution.correctOptionIds.length > 0))
              const hasTextAnswerContent =
                question.kind === 'TEXT'
                  ? question.solution.acceptedAnswers.some(
                      (answer) => answer.length > 0
                    )
                  : question.kind === 'GAPS' &&
                    question.solution.gaps.some(
                      (gap) =>
                        gap.mode === 'TEXT' &&
                        gap.acceptedAnswers.some((answer) => answer.length > 0)
                    )
              const hasGapContent =
                question.kind === 'GAPS' &&
                (question.configuration.gaps.length > 0 ||
                  question.prompt.content.some((paragraph) =>
                    paragraph.content.some((node) => node.type === 'gap')
                  ))
              const hasGapListFormatting =
                question.kind === 'GAPS' &&
                question.prompt.content.some(
                  (block) => block.type !== 'paragraph'
                )
              const hasMatchingContent =
                question.kind === 'MATCHING' &&
                (question.solution.pairs.length > 0 ||
                  [
                    ...question.configuration.left,
                    ...question.configuration.right,
                  ].some(
                    (element) => textFromDocument(element.label).length > 0
                  ))
              const convertsMultipleAnswersToSingle =
                kind === 'SINGLE_CHOICE' &&
                question.kind === 'MULTIPLE_CHOICE' &&
                question.solution.correctOptionIds.length > 1
              if (
                (kind === 'TEXT' && (hasChoiceContent || hasGapContent)) ||
                (kind === 'GAPS' &&
                  (hasChoiceContent || hasTextAnswerContent)) ||
                (kind === 'MATCHING' &&
                  (hasChoiceContent ||
                    hasTextAnswerContent ||
                    hasGapContent ||
                    hasGapListFormatting)) ||
                (question.kind === 'MATCHING' && hasMatchingContent) ||
                ((kind === 'SINGLE_CHOICE' || kind === 'MULTIPLE_CHOICE') &&
                  (hasTextAnswerContent || hasGapContent)) ||
                convertsMultipleAnswersToSingle
              ) {
                requestConfirmation({
                  action: 'change-question-type',
                  title: 'Change question type?',
                  description: convertsMultipleAnswersToSingle
                    ? 'Single choice can keep only one correct answer. The first correct answer in the option list will be kept and the others removed.'
                    : question.kind === 'MATCHING'
                      ? 'Leaving matching removes its elements and correct pairs. The prompt text stays.'
                      : question.kind === 'GAPS'
                        ? `Leaving fill in the gaps removes its gap markers, gap options and accepted gap answers. Surrounding prompt text stays.${hasGapListFormatting ? ' Bullet and ordered list formatting becomes plain paragraphs.' : ''}`
                        : kind === 'MATCHING'
                          ? 'Changing to matching keeps the prompt and explanation but clears the previous answer settings.'
                          : kind === 'GAPS'
                            ? question.kind === 'TEXT'
                              ? 'Changing this question to fill in the gaps removes its accepted text answers. The prompt text stays.'
                              : 'Changing this question to fill in the gaps removes its choice options and selected answers. The prompt text stays.'
                            : question.kind === 'TEXT'
                              ? 'Changing this question to a choice type will remove its accepted text answers.'
                              : kind === 'TEXT'
                                ? 'Changing this question to a text answer will remove its choice options and selected answer.'
                                : 'Changing between choice types resets its options and correct answers.',
                  onConfirm: () =>
                    onChange((current) => changeQuestionKind(current, kind)),
                })
                return
              }
              onChange((current) => changeQuestionKind(current, kind))
            }}
          >
            <option value='SINGLE_CHOICE'>Single choice</option>
            <option value='MULTIPLE_CHOICE'>Multiple choice</option>
            <option value='TEXT'>Text answer</option>
            <option value='GAPS'>Fill in the gaps</option>
            <option value='MATCHING'>Matching</option>
          </select>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            Move up
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            Move down
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!canDuplicate}
            onClick={onDuplicate}
          >
            Duplicate
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => void remove()}
          >
            Remove
          </Button>
        </div>
      </div>
      {question.kind === 'GAPS' ? (
        <LearningGapsQuestionFields
          question={question}
          onChange={onChange}
          requestConfirmation={requestConfirmation}
        />
      ) : (
        <>
          <label className='block space-y-1.5 text-sm font-medium'>
            Question prompt
            <Textarea
              value={textFromDocument(question.prompt)}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  prompt: documentFromText(event.target.value),
                }))
              }
              rows={2}
            />
          </label>
          <fieldset className='space-y-3'>
            <legend className='text-sm font-medium'>
              {question.kind === 'MATCHING'
                ? 'Matching pairs'
                : question.kind === 'SINGLE_CHOICE'
                  ? 'Answer options. Select the radio button for the correct answer.'
                  : question.kind === 'MULTIPLE_CHOICE'
                    ? 'Answer options. Select every correct answer.'
                    : 'Accepted text answers. Add alternatives that should also be accepted.'}
            </legend>
            {question.kind === 'MATCHING' ? (
              <LearningMatchingQuestionFields
                question={question}
                onChange={onChange}
              />
            ) : question.kind === 'TEXT' ? (
              question.solution.acceptedAnswers.map((answer, answerIndex) => (
                <div
                  key={answerIndex}
                  className='flex flex-wrap items-center gap-3'
                >
                  <Input
                    className='min-w-40 flex-1'
                    aria-label={`Accepted answer ${answerIndex + 1}`}
                    value={answer}
                    onChange={(event) =>
                      onChange((current) =>
                        current.kind === 'TEXT'
                          ? {
                              ...current,
                              solution: {
                                acceptedAnswers:
                                  current.solution.acceptedAnswers.map(
                                    (candidate, candidateIndex) =>
                                      candidateIndex === answerIndex
                                        ? event.target.value
                                        : candidate
                                  ),
                              },
                            }
                          : current
                      )
                    }
                  />
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    aria-label={`Move accepted answer ${answerIndex + 1} up`}
                    disabled={answerIndex === 0}
                    onClick={() =>
                      onChange((current) =>
                        current.kind === 'TEXT'
                          ? {
                              ...current,
                              solution: {
                                acceptedAnswers: moveLearningItem(
                                  current.solution.acceptedAnswers,
                                  answerIndex,
                                  answerIndex - 1
                                ),
                              },
                            }
                          : current
                      )
                    }
                  >
                    Move up
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    aria-label={`Move accepted answer ${answerIndex + 1} down`}
                    disabled={
                      answerIndex ===
                      question.solution.acceptedAnswers.length - 1
                    }
                    onClick={() =>
                      onChange((current) =>
                        current.kind === 'TEXT'
                          ? {
                              ...current,
                              solution: {
                                acceptedAnswers: moveLearningItem(
                                  current.solution.acceptedAnswers,
                                  answerIndex,
                                  answerIndex + 1
                                ),
                              },
                            }
                          : current
                      )
                    }
                  >
                    Move down
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    aria-label={`Remove accepted answer ${answerIndex + 1}`}
                    onClick={() =>
                      onChange((current) =>
                        current.kind === 'TEXT'
                          ? {
                              ...current,
                              solution: {
                                acceptedAnswers:
                                  current.solution.acceptedAnswers.filter(
                                    (_, candidateIndex) =>
                                      candidateIndex !== answerIndex
                                  ),
                              },
                            }
                          : current
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))
            ) : question.kind === 'SINGLE_CHOICE' ? (
              <RadioGroup
                value={question.solution.correctOptionId ?? ''}
                onValueChange={(optionId) =>
                  onChange((current) =>
                    current.kind === 'SINGLE_CHOICE'
                      ? { ...current, solution: { correctOptionId: optionId } }
                      : current
                  )
                }
                aria-label={`Correct answer for question ${index + 1}`}
              >
                {options.map((option, optionIndex) => (
                  <div
                    key={option.optionId}
                    className='flex flex-wrap items-center gap-3'
                  >
                    <RadioGroupItem
                      value={option.optionId}
                      aria-label={`Correct answer option ${optionIndex + 1}`}
                    />
                    {renderOptionFields(option, optionIndex)}
                  </div>
                ))}
              </RadioGroup>
            ) : (
              options.map((option, optionIndex) => (
                <div
                  key={option.optionId}
                  className='flex flex-wrap items-center gap-3'
                >
                  <Checkbox
                    checked={question.solution.correctOptionIds.includes(
                      option.optionId
                    )}
                    aria-label={`Correct answer option ${optionIndex + 1}`}
                    onCheckedChange={(checked) => {
                      if (typeof checked !== 'boolean') return
                      onChange((current) => {
                        if (current.kind !== 'MULTIPLE_CHOICE') return current
                        const correctOptionIds = new Set(
                          current.solution.correctOptionIds
                        )
                        if (checked) correctOptionIds.add(option.optionId)
                        else correctOptionIds.delete(option.optionId)
                        return {
                          ...current,
                          solution: { correctOptionIds: [...correctOptionIds] },
                        }
                      })
                    }}
                  />
                  {renderOptionFields(option, optionIndex)}
                </div>
              ))
            )}
          </fieldset>
          {question.kind === 'TEXT' ? (
            <Button
              type='button'
              size='sm'
              variant='outline'
              disabled={question.solution.acceptedAnswers.length >= 20}
              onClick={() =>
                onChange((current) =>
                  current.kind === 'TEXT'
                    ? {
                        ...current,
                        solution: {
                          acceptedAnswers: [
                            ...current.solution.acceptedAnswers,
                            '',
                          ],
                        },
                      }
                    : current
                )
              }
            >
              Add accepted answer
            </Button>
          ) : question.kind === 'MATCHING' ? null : (
            <Button
              type='button'
              size='sm'
              variant='outline'
              disabled={options.length >= 10}
              onClick={() =>
                onChange((current) => {
                  const option = {
                    optionId: crypto.randomUUID(),
                    label: documentFromText(''),
                  }
                  return current.kind === 'SINGLE_CHOICE'
                    ? { ...current, options: [...current.options, option] }
                    : current.kind === 'MULTIPLE_CHOICE'
                      ? {
                          ...current,
                          configuration: {
                            options: [...current.configuration.options, option],
                          },
                        }
                      : current
                })
              }
            >
              Add option
            </Button>
          )}
        </>
      )}
      <label className='block space-y-1.5 text-sm font-medium'>
        Explanation after submission
        <Textarea
          value={textFromDocument(question.explanation)}
          onChange={(event) =>
            onChange((current) => ({
              ...current,
              explanation: documentFromText(event.target.value),
            }))
          }
          rows={2}
        />
      </label>
    </article>
  )
}
