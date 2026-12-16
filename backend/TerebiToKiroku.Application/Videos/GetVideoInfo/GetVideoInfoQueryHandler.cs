using Mediator;
using TerebiToKiroku.Application.Interfaces;

namespace TerebiToKiroku.Application.Videos.GetVideoInfo
{
    public class GetVideoInfoQueryHandler(IVideoRepository videoRepository) : IQueryHandler<GetVideoInfoQuery, GetVideoInfoResponse>
    {
        private readonly IVideoRepository _videoRepository = videoRepository;

        public async ValueTask<GetVideoInfoResponse> Handle(GetVideoInfoQuery query, CancellationToken cancellationToken)
        {
            var video = await _videoRepository.GetByKey(query.Key);

            return new GetVideoInfoResponse() { Key = video.Key, Id = video.Id, CreatedAt = video.CreatedAt };
        }
    }
}
