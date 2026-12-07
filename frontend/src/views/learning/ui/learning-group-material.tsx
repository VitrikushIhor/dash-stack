import {
  type LearningDocument,
  textFromDocument,
} from '../model/learning-content'

export function LearningGroupMaterial({
  instruction,
  material,
}: {
  instruction: LearningDocument
  material: LearningDocument
}) {
  const instructionText = textFromDocument(instruction)
  const materialText = textFromDocument(material)

  return (
    <>
      {instructionText && (
        <p className='text-sm whitespace-pre-wrap'>{instructionText}</p>
      )}
      {materialText && (
        <div className='bg-muted/50 rounded-lg p-4 whitespace-pre-wrap'>
          {materialText}
        </div>
      )}
    </>
  )
}
