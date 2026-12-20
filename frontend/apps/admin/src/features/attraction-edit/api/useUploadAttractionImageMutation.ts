import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { apiClient, toApiError } from '@/shared/api'

/** 사진 파일을 올리면 서버가 R2 에 넣고 그 주소를 바로 저장한다 — 따로 PATCH 하지 않는다. */
export function useUploadAttractionImageMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, file }: { id: number; file: File }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/admin/attractions/{id}/image',
        {
          params: { path: { id } },
          // 명세의 binary 칸은 string 으로 생성된다. 실제로는 File 을 FormData 로 보낸다.
          body: { file: file as unknown as string },
          bodySerializer: (body) => {
            const form = new FormData()
            form.append('file', body.file)
            return form
          },
        },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
  })
}
