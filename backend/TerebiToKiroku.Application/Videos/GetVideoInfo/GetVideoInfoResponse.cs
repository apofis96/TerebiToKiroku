namespace TerebiToKiroku.Application.Videos.GetVideoInfo
{
    public class GetVideoInfoResponse
    {
        public required Guid Id { get; set; }
        public required DateTime CreatedAt { get; set; }
        public required string Key { get; set; }
    }
}
