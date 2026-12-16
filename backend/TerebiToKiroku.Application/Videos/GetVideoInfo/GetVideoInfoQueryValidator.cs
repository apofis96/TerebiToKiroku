using FluentValidation;

namespace TerebiToKiroku.Application.Videos.GetVideoInfo
{
    public class GetVideoInfoQueryValidator : AbstractValidator<GetVideoInfoQuery>
    {
        public GetVideoInfoQueryValidator()
        {
            RuleFor(x => x.Key).NotEmpty();
        }
    }
}
