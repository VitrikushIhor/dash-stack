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
  return (
    <>
      {textFromDocument(instruction) && (
        <p className='text-sm whitespace-pre-wrap'>
          {textFromDocument(instruction)}
        </p>
      )}
      {textFromDocument(material) && (
        <div className='bg-muted/50 rounded-lg p-4 whitespace-pre-wrap'>
          {textFromDocument(material)}
        </div>
      )}
    </>
  )
}
