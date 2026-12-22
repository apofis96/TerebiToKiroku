using Mediator;
using Microsoft.AspNetCore.Mvc;
using TerebiToKiroku.Application.Videos.GetVideoInfo;
using TerebiToKiroku.Application.Videos.StartWatchVideo;

namespace TerebiToKiroku.WebAPI.Endpoints
{
    public static class VideosEndpoints
    {
        public static void MapVideosEndpoints(this WebApplication app)
        {
            var videosApi = app.MapGroup("/videos").RequireAuthorization();
            videosApi.MapPost("/start-watch", async ([FromBody] StartWatchVideoRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var command = new StartWatchVideoCommand()
                {
                    Key = request.Key,
                    Name = request.Name,
                    Duration = request.Duration
                };
                var response = await mediator.Send(command, cancellationToken);
                return Results.Ok(response.Id);
            }).WithName("Start Watch Video");
            videosApi.MapGet("/info", async ([AsParameters] GetVideoInfoRequest request, IMediator mediator, CancellationToken cancellationToken) =>
            {
                var query = new GetVideoInfoQuery()
                {
                    Key = request.Key
                };
                var response = await mediator.Send(query, cancellationToken);

                if (response is null)
                    return Results.NotFound();
                return Results.Ok(response);
            }).WithName("Get Video Info");
        }
    }
}
