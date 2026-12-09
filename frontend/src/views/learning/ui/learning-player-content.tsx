import { Checkbox } from '@/shared/ui/core/checkbox'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  type LearningPlayerContent as PlayerContentModel,
  textFromDocument,
} from '../model/learning-content'

export function LearningPlayerContent({
  content,
  onChoose,
  onToggle,
  answers,
  disabled,
}: {
  content: PlayerContentModel
  onChoose: (questionId: string, optionId: string) => void
  onToggle: (questionId: string, optionId: string) => void
  answers: Readonly<Record<string, readonly string[]>>
  disabled: boolean
}) {
  return (
    <div className='space-y-5'>
      {content.groups.map((group, groupIndex) => (
        <section
          key={group.groupId}
          className='space-y-4 rounded-xl border p-5'
        >
          {group.title && (
            <h2 className='text-xl font-semibold'>{group.title}</h2>
          )}
          {textFromDocument(group.instruction) && (
            <p className='text-sm whitespace-pre-wrap'>
              {textFromDocument(group.instruction)}
            </p>
          )}
          {textFromDocument(group.material) && (
            <div className='bg-muted/50 rounded-lg p-4 whitespace-pre-wrap'>
              {textFromDocument(group.material)}
            </div>
          )}
          {group.questions.map((question, questionIndex) => {
            const number =
              content.groups
                .slice(0, groupIndex)
                .reduce(
                  (total, previous) => total + previous.questions.length,
                  0
                ) +
              questionIndex +
              1
            return (
              <fieldset
                key={question.questionId}
                className='space-y-3 border-t pt-4'
                disabled={disabled}
              >
                <legend className='font-medium whitespace-pre-wrap'>
                  {number}. {textFromDocument(question.prompt)}
                </legend>
                {question.kind === 'MULTIPLE_CHOICE' ? (
                  <div
                    role='group'
                    aria-label={`Answer for question ${number}`}
                    className='space-y-2'
                  >
                    <p className='text-muted-foreground text-sm'>
                      Select all that apply.
                    </p>
                    {question.options.map((option, index) => (
                      <label
                        key={option.optionId}
                        htmlFor={`answer-${question.questionId}-${option.optionId}`}
                        className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
                      >
                        <Checkbox
                          id={`answer-${question.questionId}-${option.optionId}`}
                          className='mt-1'
                          checked={(
                            answers[question.questionId] ?? []
                          ).includes(option.optionId)}
                          disabled={disabled}
                          onCheckedChange={() =>
                            onToggle(question.questionId, option.optionId)
                          }
                        />
                        <span className='whitespace-pre-wrap'>
                          {String.fromCharCode(65 + index)}.{' '}
                          {textFromDocument(option.label)}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <RadioGroup
                    aria-label={`Answer for question ${number}`}
                    value={answers[question.questionId]?.[0] ?? ''}
                    disabled={disabled}
                    onValueChange={(optionId) =>
                      onChoose(question.questionId, optionId)
                    }
                  >
                    {question.options.map((option, index) => (
                      <label
                        key={option.optionId}
                        htmlFor={`answer-${question.questionId}-${option.optionId}`}
                        className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
                      >
                        <RadioGroupItem
                          id={`answer-${question.questionId}-${option.optionId}`}
                          className='mt-1'
                          value={option.optionId}
                        />
                        <span className='whitespace-pre-wrap'>
                          {String.fromCharCode(65 + index)}.{' '}
                          {textFromDocument(option.label)}
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                )}
              </fieldset>
            )
          })}
        </section>
      ))}
    </div>
  )
}
